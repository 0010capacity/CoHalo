import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillsApi } from "@/api/skills";
import { queryKeys } from "@/lib/queryKeys";
import { getRoleDefaultSkills } from "@cohalo/shared";
import type { Skill, AgentRole } from "@cohalo/shared";
import { SKILL_CATEGORIES } from "@cohalo/shared";
import { Check, Search, ChevronDown, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface SkillSelectorProps {
  role: AgentRole;
  selectedSkillIds: string[];
  onChange: (skillIds: string[]) => void;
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

function groupSkillsByCategory(skills: Skill[]) {
  const groups: Record<string, Skill[]> = {};
  for (const skill of skills) {
    const cat = skill.category || "other";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(skill);
  }
  return groups;
}

export function SkillSelector({ role, selectedSkillIds, onChange }: SkillSelectorProps) {
  const { t } = useTranslation("components");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["development", "productivity"])
  );

  const { data: allSkills, isLoading } = useQuery({
    queryKey: queryKeys.skills.all,
    queryFn: () => skillsApi.list(),
  });

  // Get default skill names for the current role
  const defaultSkillNames = useMemo(() => getRoleDefaultSkills(role), [role]);

  // Find skill IDs for default skills
  const defaultSkillIds = useMemo(() => {
    if (!allSkills) return [] as string[];
    return allSkills
      .filter((s) => defaultSkillNames.includes(s.name))
      .map((s) => s.id);
  }, [allSkills, defaultSkillNames]);

  // Track if we've already initialized to prevent re-setting on re-renders
  const initializedRef = useRef(false);

  // Pre-select default skills when role changes (only on first load)
  useEffect(() => {
    if (!initializedRef.current && defaultSkillIds.length > 0 && selectedSkillIds.length === 0) {
      initializedRef.current = true;
      onChange(defaultSkillIds);
    }
  }, [defaultSkillIds, selectedSkillIds.length, onChange]);

  // Reset initialized flag when role changes
  useEffect(() => {
    initializedRef.current = false;
  }, [role]);

  // Group recommended skills
  const recommendedSkills = useMemo(() => {
    if (!allSkills) return [] as Skill[];
    return allSkills.filter((s) => defaultSkillNames.includes(s.name));
  }, [allSkills, defaultSkillNames]);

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

  const toggleSkill = (skillId: string) => {
    if (selectedSkillIds.includes(skillId)) {
      onChange(selectedSkillIds.filter((id) => id !== skillId));
    } else {
      onChange([...selectedSkillIds, skillId]);
    }
  };

  const selectAllRecommended = () => {
    const recommendedNotSelected = recommendedSkills
      .filter((s) => !selectedSkillIds.includes(s.id))
      .map((s) => s.id);
    if (recommendedNotSelected.length > 0) {
      onChange([...selectedSkillIds, ...recommendedNotSelected]);
    }
  };

  const filteredSkills = allSkills?.filter((skill) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      skill.name.toLowerCase().includes(term) ||
      skill.displayName.toLowerCase().includes(term) ||
      skill.description.toLowerCase().includes(term)
    );
  });

  const groupedSkills = filteredSkills ? groupSkillsByCategory(filteredSkills) : {};

  if (isLoading) {
    return (
      <div className="border-t border-border px-4 py-3">
        <div className="animate-pulse space-y-2">
          <div className="h-4 bg-muted rounded w-1/4"></div>
          <div className="h-8 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-border">
      {/* Section header */}
      <div className="px-4 py-2 flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {t("skills.title")} <span className="text-muted-foreground">({selectedSkillIds.length})</span>
        </span>
      </div>

      {/* Recommended skills section */}
      {recommendedSkills.length > 0 && (
        <div className="px-4 pb-3">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-medium">Recommended for {role}</div>
              {recommendedSkills.some((s) => !selectedSkillIds.includes(s.id)) && (
                <button
                  type="button"
                  onClick={selectAllRecommended}
                  className="text-[10px] text-primary hover:underline"
                >
                  Select all
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recommendedSkills.map((skill) => (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => toggleSkill(skill.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
                    selectedSkillIds.includes(skill.id)
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  {selectedSkillIds.includes(skill.id) ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  {skill.displayName}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="px-4 pb-3 relative">
        <Search className="absolute left-7 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder={t("skills.search_placeholder")}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Skills list by category */}
      <div className="border-t border-border max-h-64 overflow-y-auto">
        {SKILL_CATEGORIES.filter((cat) => groupedSkills[cat] && groupedSkills[cat].length > 0).map((category) => {
          const categorySkills = groupedSkills[category] ?? [];
          const selectedInCategory = categorySkills.filter((s) => selectedSkillIds.includes(s.id)).length;
          const isExpanded = expandedCategories.has(category);

          return (
            <div key={category}>
              {/* Category header */}
              <button
                type="button"
                onClick={() => toggleCategory(category)}
                className="w-full flex items-center justify-between px-4 py-2 hover:bg-muted/50 transition-colors"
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
                    ({selectedInCategory}/{categorySkills.length})
                  </span>
                </div>
              </button>

              {/* Category skills */}
              {isExpanded && (
                <div className="bg-muted/30 divide-y divide-border">
                  {categorySkills.map((skill) => (
                    <div
                      key={skill.id}
                      className="flex items-center justify-between px-4 py-2 pl-10 hover:bg-muted/50"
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
                      <button
                        type="button"
                        onClick={() => toggleSkill(skill.id)}
                        className={cn(
                          "p-1.5 rounded transition-colors shrink-0 ml-2",
                          selectedSkillIds.includes(skill.id)
                            ? "bg-primary text-primary-foreground hover:bg-primary/90"
                            : "border border-border hover:bg-muted"
                        )}
                        title={selectedSkillIds.includes(skill.id) ? t("skills.unassign") : t("skills.assign")}
                      >
                        {selectedSkillIds.includes(skill.id) ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filteredSkills && filteredSkills.length === 0 && (
          <div className="px-4 py-4 text-sm text-muted-foreground text-center">
            {t("skills.no_skills_found")}
          </div>
        )}
      </div>
    </div>
  );
}
