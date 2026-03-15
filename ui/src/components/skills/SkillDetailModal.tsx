import { useState, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillCatalogApi, type SkillCatalogEntry, type SkillCatalogDetail } from "@/api/skill-catalog";
import { skillLearningApi } from "@/api/skill-learning";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ExternalLink,
  Download,
  Calendar,
  TrendingUp,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Terminal,
  Info,
} from "lucide-react";

interface SkillDetailModalProps {
  skill: SkillCatalogEntry;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SkillDetailModal({ skill, open, onOpenChange }: SkillDetailModalProps) {
  const { t } = useTranslation("pages");
  const [selectedProviders, setSelectedProviders] = useState<string[]>(["claude"]);
  const [learnStarted, setLearnStarted] = useState(false);

  // Fetch skill detail
  const { data: detailResult, isLoading: loadingDetail } = useQuery({
    queryKey: ["skill-catalog", "detail", skill.repo, skill.skillId],
    queryFn: () => skillCatalogApi.getDetail(skill.repo, skill.skillId),
    enabled: open,
  });

  // Learn skill mutation
  const learnMutation = useMutation({
    mutationFn: () =>
      skillLearningApi.learn({
        repo: skill.repo,
        skillId: skill.skillId,
        providers: selectedProviders as any,
      }),
    onSuccess: () => {
      setLearnStarted(true);
    },
  });

  const detail = detailResult?.detail;

  const toggleProvider = (provider: string) => {
    setSelectedProviders((prev) =>
      prev.includes(provider)
        ? prev.filter((p) => p !== provider)
        : [...prev, provider]
    );
  };

  const handleLearn = () => {
    if (selectedProviders.length === 0) return;
    learnMutation.mutate();
  };

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setLearnStarted(false);
      setSelectedProviders(["claude"]);
    }
  }, [open]);

  const availableProviders = [
    { id: "claude", label: "Claude Code", icon: "🤖" },
    { id: "codex", label: "Codex", icon: "📝" },
    { id: "gemini", label: "Gemini CLI", icon: "✨" },
    { id: "opencode", label: "OpenCode", icon: "💻" },
    { id: "kimi", label: "Kimi", icon: "🌙" },
  ];

  const getAuditIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case "pass":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "fail":
        return <XCircle className="h-4 w-4 text-red-500" />;
      case "warn":
      case "pending":
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      default:
        return <Info className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>{skill.name}</span>
            <a
              href={`https://skills.sh/${skill.repo}/${skill.skillId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </DialogTitle>
          <div className="text-sm text-muted-foreground">
            {skill.repo} / {skill.skillId}
          </div>
        </DialogHeader>

        {loadingDetail ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : !detail ? (
          <div className="text-center py-8 text-muted-foreground">
            {t("skills.detail.not_found", "Could not load skill details")}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Description */}
            <div>
              <h3 className="text-sm font-medium mb-2">{t("skills.detail.description", "Description")}</h3>
              <p className="text-sm text-muted-foreground">{detail.description}</p>
            </div>

            {/* Stats */}
            <div className="flex flex-wrap gap-4">
              {detail.weeklyInstalls && (
                <div className="flex items-center gap-2 text-sm">
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    {t("skills.detail.weekly_installs", "Weekly installs")}: {detail.weeklyInstalls}
                  </span>
                </div>
              )}
              {detail.firstSeen && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    {t("skills.detail.first_seen", "First seen")}: {detail.firstSeen}
                  </span>
                </div>
              )}
            </div>

            {/* When to use */}
            {detail.whenToUse && detail.whenToUse.length > 0 && (
              <div>
                <h3 className="text-sm font-medium mb-2">{t("skills.detail.when_to_use", "When to use")}</h3>
                <ul className="text-sm text-muted-foreground space-y-1">
                  {detail.whenToUse.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-primary">•</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Platforms */}
            {detail.platforms && detail.platforms.length > 0 && (
              <div>
                <h3 className="text-sm font-medium mb-2">{t("skills.detail.platforms", "Platforms")}</h3>
                <div className="flex flex-wrap gap-2">
                  {detail.platforms.map((platform, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 px-2 py-1 bg-muted rounded text-xs"
                    >
                      <span className="font-medium">{platform.name}</span>
                      <span className="text-muted-foreground">{platform.installs}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Audits */}
            {detail.audits && detail.audits.length > 0 && (
              <div>
                <h3 className="text-sm font-medium mb-2">{t("skills.detail.audits", "Security Audits")}</h3>
                <div className="flex flex-wrap gap-2">
                  {detail.audits.map((audit, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 px-2 py-1 bg-muted rounded text-xs"
                    >
                      {getAuditIcon(audit.status)}
                      <span className="font-medium">{audit.name}</span>
                      <span className="text-muted-foreground">{audit.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Install command */}
            {detail.installCommand && (
              <div>
                <h3 className="text-sm font-medium mb-2">{t("skills.detail.install_command", "Install Command")}</h3>
                <pre className="p-2 bg-muted rounded text-xs overflow-x-auto whitespace-pre-wrap">
                  {detail.installCommand}
                </pre>
              </div>
            )}

            {/* Learn section */}
            <div className="border-t pt-4 mt-4">
              <h3 className="text-sm font-medium mb-3">{t("skills.detail.learn_skill", "Add this skill to agents")}</h3>

              {learnStarted ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 animate-pulse" />
                  {t("skills.detail.learning", "Skill learning job started. Check the skill learning page for progress.")}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {availableProviders.map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => toggleProvider(provider.id)}
                        className={`
                          flex items-center gap-2 px-3 py-1.5 text-xs rounded border transition-colors
                          ${
                            selectedProviders.includes(provider.id)
                              ? "bg-primary/10 border-primary text-primary"
                              : "bg-muted/50 border-border hover:bg-muted"
                          }
                        `}
                      >
                        <span>{provider.icon}</span>
                        <span>{provider.label}</span>
                      </button>
                    ))}
                  </div>
                  <Button
                    onClick={handleLearn}
                    disabled={selectedProviders.length === 0 || learnMutation.isPending}
                    size="sm"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    {learnMutation.isPending
                      ? t("skills.detail.starting", "Starting...")
                      : t("skills.detail.learn", "Learn Skill")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
