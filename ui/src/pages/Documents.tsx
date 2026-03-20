import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { useDialog } from "../context/DialogContext";
import { documentsApi } from "../api/documents";
import { documentsKeys } from "../lib/queryKeys";
import { PageSkeleton } from "../components/PageSkeleton";
import { EmptyState } from "../components/EmptyState";
import { DocumentTree } from "../components/DocumentTree";
import { DocumentViewer } from "../components/DocumentViewer";
import { DocumentEditor } from "../components/DocumentEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FileText, Plus, Search, FolderOpen, Sparkles } from "lucide-react";
import type { CompanyDocument } from "@cohalo/shared";

export function Documents() {
  const { t } = useTranslation("pages");
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const { openAssignDocTask } = useDialog();
  const queryClient = useQueryClient();

  const [selectedDoc, setSelectedDoc] = useState<CompanyDocument | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPath, setCurrentPath] = useState("/");

  useEffect(() => {
    setBreadcrumbs([{ label: t("documents.title") }]);
  }, [setBreadcrumbs, t]);

  const { data: documents, isLoading } = useQuery({
    queryKey: documentsKeys.list(selectedCompanyId!),
    queryFn: () => documentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const { data: searchResults, isFetching: isSearching } = useQuery({
    queryKey: documentsKeys.search(selectedCompanyId!, searchQuery),
    queryFn: () => documentsApi.search(selectedCompanyId!, searchQuery),
    enabled: !!selectedCompanyId && searchQuery.length > 1,
  });

  const createMutation = useMutation({
    mutationFn: (data: { path: string; title: string; content: string; tags: string[] }) =>
      documentsApi.create(selectedCompanyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.list(selectedCompanyId!) });
      setIsCreating(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { title?: string; content?: string; tags?: string[] } }) =>
      documentsApi.update(selectedCompanyId!, id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.list(selectedCompanyId!) });
      queryClient.invalidateQueries({ queryKey: documentsKeys.detail(selectedCompanyId!, updated.id) });
      setSelectedDoc(updated);
      setIsEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsApi.delete(selectedCompanyId!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKeys.list(selectedCompanyId!) });
      setSelectedDoc(null);
    },
  });

  if (!selectedCompanyId) {
    return <EmptyState icon={FileText} message={t("documents.select_company")} />;
  }

  if (isLoading) {
    return <PageSkeleton variant="list" />;
  }

  const handleCreate = (path: string) => {
    setIsCreating(true);
    setSelectedDoc(null);
    setIsEditing(false);
  };

  const handleSaveNew = (data: { path: string; title: string; content: string; tags: string[] }) => {
    createMutation.mutate(data);
  };

  const handleSave = (data: { title: string; content: string; tags: string[] }) => {
    if (!selectedDoc) return;
    updateMutation.mutate({ id: selectedDoc.id, data });
  };

  const handleDelete = () => {
    if (!selectedDoc) return;
    if (window.confirm(t("documents.confirm_delete"))) {
      deleteMutation.mutate(selectedDoc.id);
    }
  };

  const displayDocuments = searchQuery.length > 1 ? searchResults : documents;

  return (
    <div className="flex h-[calc(100vh-4rem)] gap-4">
      {/* Left sidebar: Document tree */}
      <div className="w-64 shrink-0 border-r border-border bg-card/30 overflow-hidden flex flex-col">
        <div className="p-3 border-b border-border">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder={t("documents.search")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-sm"
            />
          </div>
        </div>

        <div className="p-2 border-b border-border space-y-2">
          <Button size="sm" variant="outline" className="w-full" onClick={() => handleCreate(currentPath)}>
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            {t("documents.new_document")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => openAssignDocTask({ documentPath: currentPath })}
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5" />
            {t("documents.assign_to_agent")}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isSearching ? (
            <div className="p-4 text-sm text-muted-foreground">{t("states.searching")}</div>
          ) : (
            <DocumentTree
              documents={displayDocuments ?? []}
              selectedDoc={selectedDoc}
              onSelect={(doc) => {
                setSelectedDoc(doc);
                setIsEditing(false);
                setIsCreating(false);
              }}
              currentPath={currentPath}
              onNavigate={setCurrentPath}
              onNewDocument={handleCreate}
            />
          )}
        </div>
      </div>

      {/* Right content area */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        {isCreating ? (
          <DocumentEditor
            initialPath={currentPath}
            onSave={handleSaveNew}
            onCancel={() => setIsCreating(false)}
            isLoading={createMutation.isPending}
          />
        ) : isEditing && selectedDoc ? (
          <DocumentEditor
            document={selectedDoc}
            onSave={handleSave}
            onCancel={() => setIsEditing(false)}
            isLoading={updateMutation.isPending}
          />
        ) : selectedDoc ? (
          <DocumentViewer
            document={selectedDoc}
            onEdit={() => setIsEditing(true)}
            onDelete={handleDelete}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <FolderOpen className="h-12 w-12 mb-3 opacity-50" />
            <p className="text-sm">{t("documents.select_document")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
