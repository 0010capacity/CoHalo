import { and, desc, eq, ilike, or, sql, not } from "drizzle-orm";
import type { Db } from "@cohalo/db";
import { companyDocuments, documentVersions } from "@cohalo/db";
import type {
  CompanyDocument,
  DocumentVersion,
  DocumentFilters,
  CreateDocumentInput,
  UpdateDocumentInput,
} from "@cohalo/shared";
import { notFound, conflict } from "../errors.js";

function normalizePath(path: string): string {
  // Ensure path starts with /
  if (!path.startsWith("/")) {
    path = "/" + path;
  }
  // Remove trailing slash (except for root)
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  return path;
}

function getParentPath(path: string): string {
  const normalized = normalizePath(path);
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash === 0) return "/";
  return normalized.slice(0, lastSlash);
}

export function documentService(db: Db) {
  async function getById(companyId: string, id: string) {
    return db
      .select()
      .from(companyDocuments)
      .where(and(eq(companyDocuments.companyId, companyId), eq(companyDocuments.id, id)))
      .then((rows) => (rows[0] as CompanyDocument | undefined) ?? null);
  }

  async function getByPath(companyId: string, path: string) {
    const normalizedPath = normalizePath(path);
    return db
      .select()
      .from(companyDocuments)
      .where(
        and(
          eq(companyDocuments.companyId, companyId),
          eq(companyDocuments.path, normalizedPath),
        ),
      )
      .then((rows) => (rows[0] as CompanyDocument | undefined) ?? null);
  }

  async function list(companyId: string, filters?: DocumentFilters) {
    const conditions = [eq(companyDocuments.companyId, companyId)];

    if (filters?.tag) {
      conditions.push(sql`${companyDocuments.tags} @> ${JSON.stringify([filters.tag])}`);
    }

    if (filters?.pathPrefix) {
      const prefix = normalizePath(filters.pathPrefix);
      conditions.push(ilike(companyDocuments.path, `${prefix}%`));
    }

    if (!filters?.includeDeleted) {
      conditions.push(eq(companyDocuments.isDeleted, false));
    }

    return db
      .select()
      .from(companyDocuments)
      .where(and(...conditions))
      .orderBy(companyDocuments.path) as Promise<CompanyDocument[]>;
  }

  async function listFolders(companyId: string, parentPath?: string) {
    const basePath = parentPath ? normalizePath(parentPath) : "";

    // Get all non-deleted documents and extract folder paths
    const docs = await db
      .select({ path: companyDocuments.path })
      .from(companyDocuments)
      .where(
        and(
          eq(companyDocuments.companyId, companyId),
          eq(companyDocuments.isDeleted, false),
        ),
      );

    const folderSet = new Set<string>();

    for (const doc of docs) {
      const path = doc.path as string;
      // Get parent folders of this path
      const parts = path.split("/").filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        const folderPath = "/" + parts.slice(0, i + 1).join("/");
        // If looking for children of a specific parent
        if (basePath) {
          const parent = getParentPath(folderPath);
          if (parent === basePath || (basePath === "/" && parent === "")) {
            folderSet.add(folderPath);
          }
        } else {
          // Root level folders
          if (parts.length === 1) {
            folderSet.add(folderPath);
          }
        }
      }
    }

    return Array.from(folderSet).sort();
  }

  async function create(
    companyId: string,
    input: CreateDocumentInput,
    userId?: string | null,
  ) {
    const normalizedPath = normalizePath(input.path);

    // Check if path already exists
    const existing = await getByPath(companyId, normalizedPath);
    if (existing) {
      throw conflict(`Document already exists at path: ${normalizedPath}`);
    }

    const doc = await db
      .insert(companyDocuments)
      .values({
        companyId,
        path: normalizedPath,
        title: input.title,
        content: input.content ?? "",
        tags: input.tags ?? [],
        version: 1,
        isDeleted: false,
        createdBy: userId ?? null,
      })
      .returning()
      .then((rows) => rows[0] as CompanyDocument);

    // Create initial version
    await db.insert(documentVersions).values({
      documentId: doc.id,
      version: 1,
      title: doc.title,
      content: doc.content,
      createdBy: userId ?? null,
    });

    return doc;
  }

  async function update(
    companyId: string,
    id: string,
    input: UpdateDocumentInput,
    userId?: string | null,
  ) {
    const doc = await getById(companyId, id);
    if (!doc) {
      throw notFound("Document not found");
    }

    // If path is being changed, check for conflicts
    if (input.path && normalizePath(input.path) !== doc.path) {
      const existing = await getByPath(companyId, input.path);
      if (existing && existing.id !== id) {
        throw conflict(`Document already exists at path: ${input.path}`);
      }
    }

    const nextVersion = doc.version + 1;
    const newTitle = input.title ?? doc.title;
    const newContent = input.content ?? doc.content;
    const newPath = input.path ? normalizePath(input.path) : doc.path;

    const updated = await db
      .update(companyDocuments)
      .set({
        title: newTitle,
        content: newContent,
        tags: input.tags ?? doc.tags,
        path: newPath,
        version: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(companyDocuments.id, id))
      .returning()
      .then((rows) => (rows[0] as CompanyDocument | undefined) ?? null);

    if (!updated) {
      throw notFound("Document not found");
    }

    // Create new version
    await db.insert(documentVersions).values({
      documentId: id,
      version: nextVersion,
      title: newTitle,
      content: newContent,
      createdBy: userId ?? null,
    });

    return updated;
  }

  async function softDelete(companyId: string, id: string) {
    const doc = await getById(companyId, id);
    if (!doc) {
      throw notFound("Document not found");
    }

    return db
      .update(companyDocuments)
      .set({
        isDeleted: true,
        updatedAt: new Date(),
      })
      .where(eq(companyDocuments.id, id))
      .returning()
      .then((rows) => (rows[0] as CompanyDocument | undefined) ?? null);
  }

  async function search(companyId: string, query: string) {
    const searchTerm = `%${query}%`;
    return db
      .select()
      .from(companyDocuments)
      .where(
        and(
          eq(companyDocuments.companyId, companyId),
          eq(companyDocuments.isDeleted, false),
          or(
            ilike(companyDocuments.title, searchTerm),
            ilike(companyDocuments.content, searchTerm),
          ),
        ),
      )
      .orderBy(desc(companyDocuments.updatedAt))
      .limit(50) as Promise<CompanyDocument[]>;
  }

  async function getVersionHistory(documentId: string) {
    return db
      .select()
      .from(documentVersions)
      .where(eq(documentVersions.documentId, documentId))
      .orderBy(desc(documentVersions.version)) as Promise<DocumentVersion[]>;
  }

  async function getVersion(documentId: string, version: number) {
    return db
      .select()
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.documentId, documentId),
          eq(documentVersions.version, version),
        ),
      )
      .then((rows) => (rows[0] as DocumentVersion | undefined) ?? null);
  }

  async function restoreVersion(
    companyId: string,
    id: string,
    version: number,
    userId?: string | null,
  ) {
    const doc = await getById(companyId, id);
    if (!doc) {
      throw notFound("Document not found");
    }

    const versionRow = await getVersion(id, version);
    if (!versionRow) {
      throw notFound("Version not found");
    }

    const nextVersion = doc.version + 1;

    const updated = await db
      .update(companyDocuments)
      .set({
        title: versionRow.title,
        content: versionRow.content,
        version: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(companyDocuments.id, id))
      .returning()
      .then((rows) => (rows[0] as CompanyDocument | undefined) ?? null);

    if (!updated) {
      throw notFound("Document not found");
    }

    // Create new version for the restore
    await db.insert(documentVersions).values({
      documentId: id,
      version: nextVersion,
      title: versionRow.title,
      content: versionRow.content,
      createdBy: userId ?? null,
    });

    return updated;
  }

  return {
    list,
    listFolders,
    getById,
    getByPath,
    create,
    update,
    softDelete,
    search,
    getVersionHistory,
    getVersion,
    restoreVersion,
  };
}
