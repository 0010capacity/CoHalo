import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillsApi } from "@/api/skills";
import { queryKeys } from "@/lib/queryKeys";
import { getRecommendedSkillCategoriesForRole } from "@/lib/company-templates";
import type { SkillWithAssignment, SkillCategory } from "@cohalo/shared";
import { SKILL_CATEGORIES } from "@cohalo/shared";
import { Check, X, Search, ChevronDown, ChevronRight } from "lucide-react";

interface SkillsSectionProps {
  agentId: string;
  agentRole?: string;
}

const categoryIcons: Record<string, string> = {
  social: "💬",
  productivity: "📝",
  communication: "📢",
  development: "💻",
  media: "🎬",
  automation: "⚡",
  data: "📊",
  assistant: "🤖",
  system: "⚙️",
  other: "📦",
};

function groupSkillsByCategory(skills: SkillWithAssignment[]) {
  const groups: Record<string, SkillWithAssignment[]> = {};
  for (const skill of skills) {
    const cat = skill.category || "other";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(skill);
  }
  return groups;
}

export function SkillsSection({ agentId, agentRole }: SkillsSectionProps) {
  const { t } = useTranslation("components");
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(["development", "productivity"]));

  const { data: skills, isLoading } = useQuery({
    queryKey: queryKeys.agentSkills(agentId),
    queryFn: () => skillsApi.listWithUnassigned(agentId),
  });

  const assignMutation = useMutation({
    mutationFn: (skillId: string) => skillsApi.assign(agentId, skillId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agentSkills(agentId) });
    },
  });

  const unassignMutation = useMutation({
    mutationFn: (skillId: string) => skillsApi.unassign(agentId, skillId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agentSkills(agentId) });
    },
  });

  const toggleEnabledMutation = useMutation({
    mutationFn: ({ skillId, enabled }: { skillId: string; enabled: boolean }) =>
      skillsApi.toggleEnabled(agentId, skillId, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agentSkills(agentId) });
    },
  });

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

  const filteredSkills = skills?.filter((skill) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      skill.name.toLowerCase().includes(term) ||
      skill.displayName.toLowerCase().includes(term) ||
      skill.description.toLowerCase().includes(term)
    );
  });

  const groupedSkills = filteredSkills ? groupSkillsByCategory(filteredSkills) : {};
  const assignedCount = skills?.filter((s) => s.isAssigned).length ?? 0;

  const recommendedCategories = useMemo<SkillCategory[]>(() => {
    return getRecommendedSkillCategoriesForRole(agentRole);
  }, [agentRole]);

  const recommendedSkills = useMemo(() => {
    if (!skills) return [] as SkillWithAssignment[];
    return skills.filter((skill) => recommendedCategories.includes(skill.category));
  }, [recommendedCategories, skills]);

  const missingRecommendedSkills = useMemo(() => {
    return recommendedSkills.filter((skill) => !skill.isAssigned);
  }, [recommendedSkills]);

  const applyRecommendedMutation = useMutation({
    mutationFn: () => skillsApi.batchAssign(agentId, missingRecommendedSkills.map((skill) => skill.id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agentSkills(agentId) });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-medium">{t("skills.title")}</h3>
        <div className="animate-pulse border border-border rounded-lg p-4">
          <div className="h-4 bg-muted rounded w-1/3 mb-2"></div>
          <div className="h-4 bg-muted rounded w-1/2"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">
          {t("skills.title")} <span className="text-muted-foreground">({assignedCount})</span>
        </h3>
        {missingRecommendedSkills.length > 0 && (
          <button
            type="button"
            className="inline-flex items-center rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent/50 transition-colors"
            onClick={() => applyRecommendedMutation.mutate()}
            disabled={applyRecommendedMutation.isPending}
            title="Assign recommended skills for this role"
          >
            {applyRecommendedMutation.isPending
              ? "Applying..."
              : `Apply recommended (${missingRecommendedSkills.length})`}
          </button>
        )}
      </div>

      {recommendedSkills.length > 0 && (
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <div className="text-xs font-medium">Recommended for this agent type</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {recommendedSkills.slice(0, 8).map((skill) => (
              <span
                key={skill.id}
                className={`text-[11px] px-1.5 py-0.5 rounded ${
                  skill.isAssigned
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {skill.displayName}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder={t("skills.search_placeholder")}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Skills list by category */}
      <div className="border border-border rounded-lg divide-y divide-border max-h-96 overflow-y-auto">
        {SKILL_CATEGORIES.filter((cat) => groupedSkills[cat] && groupedSkills[cat].length > 0).map((category) => {
          const categorySkills = groupedSkills[category] ?? [];
          const assignedInCategory = categorySkills.filter((s) => s.isAssigned).length;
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
                  <span className="text-lg">{categoryIcons[category] ?? "📦"}</span>
                  <span className="text-sm font-medium capitalize">{category}</span>
                  <span className="text-xs text-muted-foreground">
                    ({assignedInCategory}/{categorySkills.length})
                  </span>
                </div>
              </button>

              {/* Category skills */}
              {isExpanded && (
                <div className="bg-muted/30 divide-y divide-border">
                  {categorySkills.map((skill) => (
                    <div
                      key={skill.id}
                      className="flex items-center justify-between px-3 py-2 pl-10 hover:bg-muted/50"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{skill.displayName}</div>
                          <div className="text-xs text-muted-foreground truncate">{skill.description}</div>
                          {skill.installedProviders && skill.installedProviders.length > 0 && (
                            <div className="flex gap-1 mt-1 flex-wrap">
                              {skill.installedProviders.map((provider: string) => (
                                <span
                                  key={provider}
                                  className="text-[10px] px-1 py-0.5 bg-blue-100 text-blue-700 rounded dark:bg-blue-900 dark:text-blue-300"
                                >
                                  {provider}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {skill.isAssigned && !skill.agentSkillEnabled && (
                          <span className="text-xs text-muted-foreground px-1.5 py-0.5 bg-muted rounded">
                            {t("skills.disabled")}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (skill.isAssigned) {
                              unassignMutation.mutate(skill.id);
                            } else {
                              assignMutation.mutate(skill.id);
                            }
                          }}
                          disabled={assignMutation.isPending || unassignMutation.isPending}
                          className={`p-1.5 rounded transition-colors ${
                            skill.isAssigned
                              ? "bg-primary text-primary-foreground hover:bg-primary/90"
                              : "border border-border hover:bg-muted"
                          }`}
                          title={skill.isAssigned ? t("skills.unassign") : t("skills.assign")}
                        >
                          {skill.isAssigned ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filteredSkills && filteredSkills.length === 0 && (
          <div className="px-3 py-4 text-sm text-muted-foreground text-center">
            {t("skills.no_skills_found")}
          </div>
        )}
      </div>
    </div>
  );
}

function Plus({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
