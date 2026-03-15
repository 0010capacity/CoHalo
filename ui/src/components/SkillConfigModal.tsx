import { useState } from "react";
import { useTranslation } from "react-i18next";
import { skillsApi } from "@/api/skills";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { Skill } from "@paperclipai/shared";
import { Button } from "@/components/ui/button";
import { X, Check, AlertTriangle, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

interface SkillConfigModalProps {
  skill: Skill;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SkillConfigModal({ skill, open, onOpenChange }: SkillConfigModalProps) {
  const { t } = useTranslation("components");
  const queryClient = useQueryClient();
  const [isEnabled, setIsEnabled] = useState(skill.isEnabled);

  const updateMutation = useMutation({
    mutationFn: (data: { isEnabled?: boolean }) =>
      skillsApi.update(skill.id, {
        isEnabled: data.isEnabled,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.skills.all });
      onOpenChange(false);
    },
  });

  const handleSave = () => {
    updateMutation.mutate({ isEnabled });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={() => onOpenChange(false)}
      />

      {/* Modal */}
      <div className="relative bg-background border border-border rounded-lg shadow-lg w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">{skill.displayName}</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Description */}
          <p className="text-sm text-muted-foreground">{skill.description}</p>

          {/* Category */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t("skills.category")}:</span>
            <span className="capitalize">{skill.category}</span>
          </div>

          {/* Homepage link */}
          {skill.homepage && (
            <a
              href={skill.homepage}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-sm text-primary hover:underline"
            >
              {t("skills.homepage")}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {/* Requirements */}
          {(skill.requiresEnv.length > 0 || skill.requiresBins.length > 0) && (
            <div className="space-y-3">
              <h3 className="text-sm font-medium">{t("skills.requirements")}</h3>

              {/* Environment variables */}
              {skill.requiresEnv.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">
                    {t("skills.environment_variables")}
                  </span>
                  <div className="space-y-1">
                    {skill.requiresEnv.map((env) => (
                      <div
                        key={env}
                        className="flex items-center gap-2 px-2 py-1.5 bg-muted/50 rounded text-xs font-mono"
                      >
                        <AlertTriangle className="h-3 w-3 text-yellow-500" />
                        <span>{env}</span>
                        <span className="text-muted-foreground ml-auto">
                          {t("skills.must_set")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Required binaries */}
              {skill.requiresBins.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">
                    {t("skills.required_tools")}
                  </span>
                  <div className="space-y-1">
                    {skill.requiresBins.map((bin) => (
                      <div
                        key={bin}
                        className="flex items-center gap-2 px-2 py-1.5 bg-muted/50 rounded text-xs font-mono"
                      >
                        <AlertTriangle className="h-3 w-3 text-yellow-500" />
                        <span>{bin}</span>
                        <span className="text-muted-foreground ml-auto">
                          {t("skills.must_install")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Install instructions */}
              {skill.install && skill.install.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">
                    {t("skills.install_instructions")}
                  </span>
                  <div className="space-y-1">
                    {skill.install.map((inst) => (
                      <div
                        key={inst.id}
                        className="px-2 py-1.5 bg-muted/50 rounded text-xs"
                      >
                        <div className="font-medium mb-1">{inst.label}</div>
                        <code className="text-muted-foreground">
                          {inst.kind === "brew" && `brew install ${inst.formula ?? inst.bins[0]}`}
                          {inst.kind === "npm" && `npm install -g ${inst.package ?? inst.bins[0]}`}
                          {inst.kind === "go" && `go install ${inst.module ?? inst.bins[0]}`}
                          {inst.kind === "uv" && `uv tool install ${inst.package ?? inst.bins[0]}`}
                          {inst.kind === "download" && inst.url}
                        </code>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Skill content preview */}
          {skill.content && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-medium">{t("skills.content_preview")}</h3>
              <pre className="text-xs bg-muted/50 p-2 rounded overflow-x-auto max-h-40">
                {skill.content.slice(0, 500)}
                {skill.content.length > 500 && "..."}
              </pre>
            </div>
          )}

          {/* Enable/Disable toggle - only for custom skills */}
          {!skill.isBundled && (
            <div className="flex items-center justify-between py-2 border-t border-border">
              <span className="text-sm">{t("skills.enabled")}</span>
              <button
                type="button"
                onClick={() => setIsEnabled(!isEnabled)}
                className={cn(
                  "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                  isEnabled ? "bg-primary" : "bg-muted"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4 w-4 transform rounded-full bg-background transition-transform",
                    isEnabled ? "translate-x-4" : "translate-x-0.5"
                  )}
                />
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        {!skill.isBundled && (
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-border">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              {t("skills.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? t("skills.saving") : t("skills.save")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
