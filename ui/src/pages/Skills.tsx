import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillsApi } from "@/api/skills";
import { skillLearningApi } from "@/api/skill-learning";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { queryKeys } from "@/lib/queryKeys";
import { PageSkeleton } from "@/components/PageSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { SkillConfigModal } from "@/components/SkillConfigModal";
import { SkillCatalog } from "@/components/skills/SkillCatalog";
import { SKILL_CATEGORIES, type Skill, type SkillCategory } from "@cohalo/shared";
import { Button } from "@/components/ui/button";
import {
  Search,
  Plus,
  ChevronDown,
  ChevronRight,
  Settings,
  Trash2,
  ExternalLink,
  Puzzle,
  MessageCircle,
  FileText,
  Megaphone,
  Code,
  Film,
  Zap,
  BarChart3,
  Bot,
  Settings2,
  Package,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  social: MessageCircle,
  productivity: FileText,
  communication: Megaphone,
  development: Code,
  media: Film,
  automation: Zap,
  data: BarChart3,
  assistant: Bot,
  system: Settings2,
  other: Package,
};

const categoryLabels: Record<string, string> = {
  social: "Social",
  productivity: "Productivity",
  communication: "Communication",
  development: "Development",
  media: "Media",
  automation: "Automation",
  data: "Data",
  assistant: "Assistant",
  system: "System",
  other: "Other",
};

function groupSkillsByCategory(skills: Skill[]) {
  const groups: Record<string, Skill[]> = {};
  for (const skill of skills) {
    const cat = skill.category || "other";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(skill);
  }
  return groups;
}

export function Skills() {
  const { t } = useTranslation("pages");
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"installed" | "catalog">("installed");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["development", "productivity", "assistant"])
  );
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
  const [configModalOpen, setConfigModalOpen] = useState(false);

  const { data: skills, isLoading } = useQuery({
    queryKey: queryKeys.skills.all,
    queryFn: () => skillsApi.list(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => skillsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.skills.all });
    },
  });

  // Sync installed skills mutation
  const syncMutation = useMutation({
    mutationFn: () => skillLearningApi.syncInstalled(),
    onSuccess: (result) => {
      if (result.synced > 0) {
        queryClient.invalidateQueries({ queryKey: queryKeys.skills.all });
      }
    },
  });

  // Auto-sync on page load (only once)
  const [hasAutoSynced, setHasAutoSynced] = useState(false);
  useEffect(() => {
    if (!hasAutoSynced && activeTab === "installed") {
      setHasAutoSynced(true);
      syncMutation.mutate();
    }
  }, [activeTab, hasAutoSynced]);

  useEffect(() => {
    setBreadcrumbs([{ label: t("skills.title") }]);
  }, [setBreadcrumbs, t]);

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const filteredSkills = useMemo(() => {
    if (!skills) return [];
    if (!searchTerm) return skills;

    const term = searchTerm.toLowerCase();
    return skills.filter(
      (skill) =>
        skill.name.toLowerCase().includes(term) ||
        skill.displayName.toLowerCase().includes(term) ||
        skill.description.toLowerCase().includes(term)
    );
  }, [skills, searchTerm]);

  const groupedSkills = useMemo(() => groupSkillsByCategory(filteredSkills), [filteredSkills]);

  const handleConfigureSkill = (skill: Skill) => {
    setSelectedSkill(skill);
    setConfigModalOpen(true);
  };

  const handleDeleteSkill = (skill: Skill) => {
    if (skill.isBundled) return;
    if (window.confirm(t("skills.delete_confirm", { name: skill.displayName }))) {
      deleteMutation.mutate(skill.id);
    }
  };

  if (isLoading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">{t("skills.title")}</h1>
        <div className="flex items-center gap-2">
          {activeTab === "installed" && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
              >
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", syncMutation.isPending && "animate-spin")} />
                {syncMutation.isPending
                  ? t("skills.syncing", "Syncing...")
                  : t("skills.sync_installed", "Sync Installed")}
              </Button>
              <Button size="sm" variant="outline" disabled>
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                {t("skills.new_skill")}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("installed")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "installed"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {t("skills.tabs.installed", "My Skills")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={cn(
            "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
            activeTab === "catalog"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {t("skills.tabs.catalog", "Catalog")}
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "catalog" ? (
        <SkillCatalog />
      ) : (
        <>
          {/* Search */}
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={t("skills.search_placeholder")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Stats */}
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span>
              {filteredSkills.length} {t("skills.total_skills")}
            </span>
            <span>
              {filteredSkills.filter((s) => !s.isBundled).length} {t("skills.custom_skills")}
            </span>
          </div>

          {/* Skills list by category */}
          <div className="border border-border rounded-lg divide-y divide-border">
            {SKILL_CATEGORIES.filter((cat) => groupedSkills[cat] && groupedSkills[cat].length > 0).map(
              (category) => {
                const categorySkills = groupedSkills[category] ?? [];
                const isExpanded = expandedCategories.has(category);

                return (
                  <div key={category}>
                    {/* Category header */}
                    <button
                      type="button"
                      onClick={() => toggleCategory(category)}
                      className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        )}
                        {(() => {
                          const Icon = categoryIcons[category] ?? Package;
                          return <Icon className="h-4 w-4 text-muted-foreground" />;
                        })()}
                        <span className="text-sm font-medium">
                          {categoryLabels[category] ?? category}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({categorySkills.length})
                        </span>
                      </div>
                    </button>

                    {/* Category skills */}
                    {isExpanded && (
                      <div className="bg-muted/30 divide-y divide-border">
                        {categorySkills.map((skill) => (
                          <div
                            key={skill.id}
                            className="flex items-center justify-between px-3 py-3 pl-10 hover:bg-muted/50"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium truncate">
                                    {skill.displayName}
                                  </span>
                                  {!skill.isBundled && (
                                    <span className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground">
                                      {t("skills.custom")}
                                    </span>
                                  )}
                                  {!skill.isEnabled && (
                                    <span className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground">
                                      {t("skills.disabled")}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground truncate mt-0.5">
                                  {skill.description}
                                </div>
                                {(skill.requiresEnv.length > 0 || skill.requiresBins.length > 0) && (
                                  <div className="flex items-center gap-2 mt-1">
                                    {skill.requiresEnv.length > 0 && (
                                      <span className="text-[10px] text-muted-foreground">
                                        {t("skills.requires_env")}: {skill.requiresEnv.join(", ")}
                                      </span>
                                    )}
                                    {skill.requiresBins.length > 0 && (
                                      <span className="text-[10px] text-muted-foreground">
                                        {t("skills.requires_bins")}: {skill.requiresBins.join(", ")}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {skill.homepage && (
                                <a
                                  href={skill.homepage}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                                  title={t("skills.homepage")}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleConfigureSkill(skill)}
                                className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                                title={t("skills.configure")}
                              >
                                <Settings className="h-4 w-4" />
                              </button>
                              {!skill.isBundled && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSkill(skill)}
                                  disabled={deleteMutation.isPending}
                                  className="p-1.5 text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
                                  title={t("skills.delete")}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
            )}

            {filteredSkills.length === 0 && (
              <EmptyState icon={Puzzle} message={t("skills.no_skills_found")} />
            )}
          </div>
        </>
      )}

      {/* Config Modal */}
      {selectedSkill && (
        <SkillConfigModal
          skill={selectedSkill}
          open={configModalOpen}
          onOpenChange={setConfigModalOpen}
        />
      )}
    </div>
  );
}
