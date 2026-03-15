import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { skillCatalogApi, type SkillCatalogEntry } from "@/api/skill-catalog";
import { SkillDetailModal } from "./SkillDetailModal";
import { Button } from "@/components/ui/button";
import { Search, RefreshCw, ExternalLink, Download, Package } from "lucide-react";

const pageSize = 100;

export function SkillCatalog() {
  const { t } = useTranslation("pages");
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSkill, setSelectedSkill] = useState<SkillCatalogEntry | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["skill-catalog"],
    queryFn: () => skillCatalogApi.list(),
  });

  const clearCacheMutation = useMutation({
    mutationFn: () => skillCatalogApi.clearCache(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["skill-catalog"] });
    },
  });

  const filteredSkills = useMemo(() => {
    if (!data?.skills) return [];
    if (!searchTerm) return data.skills.slice(0, pageSize);

    const term = searchTerm.toLowerCase();
    return data.skills.filter(
      (skill) =>
        skill.name.toLowerCase().includes(term) ||
        skill.skillId.toLowerCase().includes(term) ||
        skill.repo.toLowerCase().includes(term)
    ).slice(0, pageSize);
  }, [data?.skills, searchTerm]);

  const handleSelectSkill = (skill: SkillCatalogEntry) => {
    setSelectedSkill(skill);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">{t("skills.catalog.title", "Skill Catalog")}</h2>
        <div className="flex items-center gap-2">
          {data?.fromCache && (
            <span className="text-xs text-muted-foreground">
              {t("skills.catalog.cached", "cached")}
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => clearCacheMutation.mutate()}
            disabled={clearCacheMutation.isPending}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${clearCacheMutation.isPending ? "animate-spin" : ""}`} />
            {t("skills.catalog.refresh", "Refresh")}
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder={t("skills.catalog.search_placeholder", "Search skills.sh...")}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span>
          {filteredSkills.length} {t("skills.catalog.skills_shown", "skills shown")}
        </span>
        {data?.skills && data.skills.length > filteredSkills.length && (
          <span>
            ({t("skills.catalog.of_total", "of")} {data.skills.length})
          </span>
        )}
      </div>

      {/* Skills list */}
      <div className="border border-border rounded-lg divide-y divide-border">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : filteredSkills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <Package className="h-8 w-8 mb-2" />
            <span>{t("skills.catalog.no_skills_found", "No skills found")}</span>
          </div>
        ) : (
          filteredSkills.map((skill) => (
            <div
              key={`${skill.repo}/${skill.skillId}`}
              className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 cursor-pointer"
              onClick={() => handleSelectSkill(skill)}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-sm text-muted-foreground w-6 shrink-0">
                  #{skill.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">
                      {skill.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {skill.repo}
                    </span>
                  </div>
                  {skill.installs > 0 && (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {t("skills.catalog.installs", "installs")}: {skill.installs.toLocaleString()}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ExternalLink className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          ))
        )}
      </div>

      {/* Detail Modal */}
      {selectedSkill && (
        <SkillDetailModal
          skill={selectedSkill}
          open={!!selectedSkill}
          onOpenChange={(open) => {
            if (!open) setSelectedSkill(null);
          }}
        />
      )}
    </div>
  );
}
