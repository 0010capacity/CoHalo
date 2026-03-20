import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileText, Edit, Trash2, History, Tag, X } from "lucide-react";
import { documentsApi } from "../api/documents";
import { documentsKeys } from "../lib/queryKeys";
import { MarkdownBody } from "./MarkdownBody";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "../lib/utils";
import type { CompanyDocument, DocumentVersion } from "@cohalo/shared";

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface DocumentViewerProps {
  document: CompanyDocument;
  onEdit: () => void;
  onDelete: () => void;
}

export function DocumentViewer({ document, onEdit, onDelete }: DocumentViewerProps) {
  const { t } = useTranslation("pages");
  const [showVersions, setShowVersions] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<DocumentVersion | null>(null);

  const { data: versions, isLoading: loadingVersions } = useQuery({
    queryKey: documentsKeys.versions(document.companyId, document.id),
    queryFn: () => documentsApi.getVersionHistory(document.companyId, document.id),
    enabled: showVersions,
  });

  const { data: versionContent, isLoading: loadingVersionContent } = useQuery({
    queryKey: [...documentsKeys.versions(document.companyId, document.id), selectedVersion?.version],
    queryFn: () => documentsApi.getVersion(document.companyId, document.id, selectedVersion!.version),
    enabled: !!selectedVersion,
  });

  const displayContent = selectedVersion ? versionContent?.content : document.content;
  const displayTitle = selectedVersion ? versionContent?.title : document.title;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 border-b border-border p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold truncate">{displayTitle || document.title}</h1>
            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <FileText className="h-3 w-3" />
                {document.path}
              </span>
              <span>v{document.version}</span>
              <span>{t("documents.updated_at", { date: formatDate(document.updatedAt) })}</span>
            </div>
            {document.tags.length > 0 && (
              <div className="flex items-center gap-1 mt-2 flex-wrap">
                <Tag className="h-3 w-3 text-muted-foreground" />
                {document.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button size="sm" variant="ghost" onClick={() => setShowVersions(!showVersions)}>
              <History className="h-3.5 w-3.5 mr-1" />
              {t("documents.history")}
            </Button>
            <Button size="sm" variant="ghost" onClick={onEdit}>
              <Edit className="h-3.5 w-3.5 mr-1" />
              {t("documents.edit")}
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={onDelete}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Content area with optional version sidebar */}
      <div className="flex-1 min-h-0 flex">
        {/* Main content */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="p-6 max-w-4xl">
            {selectedVersion && (
              <div className="mb-4 p-2 bg-amber-100 dark:bg-amber-900/30 rounded text-sm text-amber-800 dark:text-amber-200 flex items-center justify-between">
                <span>
                  {t("documents.viewing_version", { version: selectedVersion.version })}
                  {selectedVersion.createdAt && ` - ${formatDateTime(selectedVersion.createdAt)}`}
                </span>
                <Button size="sm" variant="ghost" className="h-6" onClick={() => setSelectedVersion(null)}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
            {loadingVersionContent ? (
              <div className="text-sm text-muted-foreground">{t("states.loading")}</div>
            ) : (
              <MarkdownBody className="min-h-[200px]">
                {displayContent || t("documents.empty_content")}
              </MarkdownBody>
            )}
          </div>
        </div>

        {/* Version history sidebar */}
        {showVersions && (
          <div className="w-64 shrink-0 border-l border-border bg-card/30">
            <ScrollArea className="h-full">
              <div className="p-3">
                <h3 className="text-sm font-medium mb-3">{t("documents.version_history")}</h3>
                {loadingVersions ? (
                  <div className="text-sm text-muted-foreground">{t("states.loading")}</div>
                ) : versions && versions.length > 0 ? (
                  <div className="space-y-1">
                    {versions.map((v) => (
                      <button
                        key={v.id}
                        className={cn(
                          "w-full text-left p-2 rounded text-sm hover:bg-accent/50",
                          selectedVersion?.version === v.version && "bg-accent",
                        )}
                        onClick={() => setSelectedVersion(v)}
                      >
                        <div className="font-medium">v{v.version}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {formatDateTime(v.createdAt)}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground">{t("documents.no_versions")}</div>
                )}
              </div>
            </ScrollArea>
          </div>
        )}
      </div>
    </div>
  );
}
