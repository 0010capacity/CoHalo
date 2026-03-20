import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Save, X, Tag, Plus } from "lucide-react";
import { MarkdownEditor } from "./MarkdownEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "../lib/utils";
import type { CompanyDocument } from "@cohalo/shared";

interface DocumentEditorProps {
  document?: CompanyDocument;
  initialPath?: string;
  onSave: (data: { path: string; title: string; content: string; tags: string[] }) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function DocumentEditor({ document, initialPath = "/", onSave, onCancel, isLoading }: DocumentEditorProps) {
  const { t } = useTranslation("pages");
  const [title, setTitle] = useState(document?.title ?? "");
  const [content, setContent] = useState(document?.content ?? "");
  const [path, setPath] = useState(document?.path ?? initialPath);
  const [tags, setTags] = useState<string[]>(document?.tags ?? []);
  const [newTag, setNewTag] = useState("");

  const isNew = !document;

  useEffect(() => {
    if (document) {
      setTitle(document.title);
      setContent(document.content);
      setPath(document.path);
      setTags(document.tags);
    }
  }, [document]);

  const handleAddTag = () => {
    const trimmed = newTag.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setNewTag("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddTag();
    }
  };

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({
      path: path.startsWith("/") ? path : "/" + path,
      title: title.trim(),
      content,
      tags,
    });
  };

  const canSave = title.trim().length > 0 && path.trim().length > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 border-b border-border p-4">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h1 className="text-lg font-semibold">
            {isNew ? t("documents.new_document") : t("documents.edit_document")}
          </h1>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onCancel} disabled={isLoading}>
              <X className="h-3.5 w-3.5 mr-1" />
              {t("common.cancel")}
            </Button>
            <Button size="sm" onClick={handleSave} disabled={!canSave || isLoading}>
              <Save className="h-3.5 w-3.5 mr-1" />
              {t("common.save")}
            </Button>
          </div>
        </div>

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-1 block">{t("documents.path")}</label>
              <Input
                value={path}
                onChange={(e) => setPath(e.target.value)}
                placeholder="/rules/coding-standards"
                disabled={!isNew || isLoading}
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t("documents.title")}</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("documents.title_placeholder")}
                disabled={isLoading}
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">{t("documents.tags")}</label>
            <div className="flex items-center gap-2 flex-wrap">
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="gap-1">
                  {tag}
                  <button
                    onClick={() => handleRemoveTag(tag)}
                    className="ml-1 hover:text-destructive"
                    disabled={isLoading}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <div className="flex items-center gap-1">
                <Input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t("documents.add_tag")}
                  className="h-7 w-32 text-sm"
                  disabled={isLoading}
                />
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={handleAddTag} disabled={!newTag.trim() || isLoading}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        <MarkdownEditor
          value={content}
          onChange={setContent}
          placeholder={t("documents.content_placeholder")}
          className="min-h-[400px]"
          bordered
        />
      </div>
    </div>
  );
}
