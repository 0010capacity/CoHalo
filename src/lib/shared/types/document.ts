export interface CompanyDocument {
  id: string;
  companyId: string;
  path: string;
  title: string;
  content: string;
  tags: string[];
  version: number;
  isDeleted: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  title: string;
  content: string;
  createdBy: string | null;
  createdAt: Date;
}

export interface DocumentFilters {
  tag?: string;
  pathPrefix?: string;
  includeDeleted?: boolean;
}

export interface CreateDocumentInput {
  path: string;
  title: string;
  content?: string;
  tags?: string[];
}

export interface UpdateDocumentInput {
  title?: string;
  content?: string;
  tags?: string[];
  path?: string;
}
