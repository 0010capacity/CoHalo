import { useMemo } from "react";
import { ChevronRight, ChevronDown, File, Folder, FolderOpen, Plus } from "lucide-react";
import { cn } from "../lib/utils";
import type { CompanyDocument } from "@cohalo/shared";

interface DocumentTreeProps {
  documents: CompanyDocument[];
  selectedDoc: CompanyDocument | null;
  onSelect: (doc: CompanyDocument) => void;
  currentPath: string;
  onNavigate: (path: string) => void;
  onNewDocument: (path: string) => void;
}

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  children: TreeNode[];
  document?: CompanyDocument;
}

function buildTree(documents: CompanyDocument[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", isFolder: true, children: [] };

  for (const doc of documents) {
    const parts = doc.path.split("/").filter(Boolean);
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      const childPath = "/" + parts.slice(0, i + 1).join("/");

      let child = current.children.find((c) => c.name === part);

      if (!child) {
        child = {
          name: part,
          path: childPath,
          isFolder: !isLast,
          children: [],
          document: isLast ? doc : undefined,
        };
        current.children.push(child);
      } else if (isLast) {
        child.document = doc;
        child.isFolder = false;
      }

      current = child;
    }
  }

  // Sort folders first, then files, both alphabetically
  const sortChildren = (nodes: TreeNode[]): TreeNode[] => {
    return nodes
      .sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) => ({
        ...node,
        children: sortChildren(node.children),
      }));
  };

  return sortChildren(root.children);
}

function TreeNodeView({
  node,
  selectedDoc,
  expandedFolders,
  onToggleExpand,
  onSelect,
  onNewDocument,
  depth = 0,
}: {
  node: TreeNode;
  selectedDoc: CompanyDocument | null;
  expandedFolders: Set<string>;
  onToggleExpand: (path: string) => void;
  onSelect: (doc: CompanyDocument) => void;
  onNewDocument: (path: string) => void;
  depth?: number;
}) {
  const isExpanded = expandedFolders.has(node.path);
  const isSelected = selectedDoc?.id === node.document?.id;

  if (node.isFolder) {
    return (
      <div>
        <button
          className={cn(
            "w-full flex items-center gap-1 px-2 py-1.5 text-sm hover:bg-accent/50 rounded-sm group",
            isExpanded && "bg-accent/30",
          )}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          onClick={() => onToggleExpand(node.path)}
        >
          <ChevronRight
            className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", isExpanded && "rotate-90")}
          />
          {isExpanded ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          )}
          <span className="truncate">{node.name}</span>
          <Plus
            className="h-3 w-3 ml-auto opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              onNewDocument(node.path);
            }}
          />
        </button>
        {isExpanded && (
          <div>
            {node.children.map((child) => (
              <TreeNodeView
                key={child.path}
                node={child}
                selectedDoc={selectedDoc}
                expandedFolders={expandedFolders}
                onToggleExpand={onToggleExpand}
                onSelect={onSelect}
                onNewDocument={onNewDocument}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      className={cn(
        "w-full flex items-center gap-1 px-2 py-1.5 text-sm hover:bg-accent/50 rounded-sm",
        isSelected && "bg-accent text-accent-foreground",
      )}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      onClick={() => node.document && onSelect(node.document)}
    >
      <span className="w-3.5" />
      <File className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{node.name}</span>
    </button>
  );
}

export function DocumentTree({
  documents,
  selectedDoc,
  onSelect,
  currentPath,
  onNavigate,
  onNewDocument,
}: DocumentTreeProps) {
  const tree = useMemo(() => buildTree(documents), [documents]);

  // Auto-expand folders to show current path
  const expandedFolders = useMemo(() => {
    const folders = new Set<string>();
    const parts = currentPath.split("/").filter(Boolean);
    let path = "";
    for (const part of parts) {
      path += "/" + part;
      folders.add(path);
    }
    // Also expand root folders
    for (const node of tree) {
      if (node.isFolder) {
        folders.add(node.path);
      }
    }
    return folders;
  }, [currentPath, tree]);

  const handleToggleExpand = (path: string) => {
    // For simplicity, we'll use a controlled approach
    // In a real implementation, you'd manage expanded state separately
  };

  if (documents.length === 0) {
    return (
      <div className="p-4 text-sm text-muted-foreground text-center">
        <FolderOpen className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p>No documents yet</p>
        <p className="text-xs mt-1">Click "New Document" to create one</p>
      </div>
    );
  }

  return (
    <div className="py-1">
      {tree.map((node) => (
        <TreeNodeView
          key={node.path}
          node={node}
          selectedDoc={selectedDoc}
          expandedFolders={expandedFolders}
          onToggleExpand={handleToggleExpand}
          onSelect={onSelect}
          onNewDocument={onNewDocument}
        />
      ))}
    </div>
  );
}
