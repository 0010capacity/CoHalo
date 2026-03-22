import {
  Inbox,
  CircleDot,
  Target,
  LayoutDashboard,
  DollarSign,
  History,
  Search,
  SquarePen,
  Network,
  Settings,
  Users,
  Puzzle,
  FileText,
  Clock,
  Building2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { SidebarSection } from "./SidebarSection";
import { SidebarNavItem } from "./SidebarNavItem";
import { SidebarProjects } from "./SidebarProjects";
import { SidebarAgents } from "./SidebarAgents";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { sidebarBadgesApi } from "../api/sidebarBadges";
import { heartbeatsApi } from "../api/heartbeats";
import { queryKeys } from "../lib/queryKeys";
import { Button } from "@/components/ui/button";

export function Sidebar() {
  const { t } = useTranslation("navigation");
  const { openNewIssue, openAppSettings } = useDialog();
  const { selectedCompanyId, selectedCompany } = useCompany();
  const navigate = useNavigate();
  const { data: sidebarBadges } = useQuery({
    queryKey: queryKeys.sidebarBadges(selectedCompanyId!),
    queryFn: () => sidebarBadgesApi.get(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });
  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(selectedCompanyId!),
    queryFn: () => heartbeatsApi.liveRunsForCompany(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    refetchInterval: 10_000,
  });
  const liveRunCount = liveRuns?.length ?? 0;

  function openSearch() {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
  }

  return (
    <aside className="w-60 h-full min-h-0 border-r border-border bg-background flex flex-col">
      {/* Top bar: Company name (bold) + Search — aligned with top sections (no visible border) */}
      <div className="flex items-center gap-1 px-3 h-12 shrink-0">
        {selectedCompany?.brandColor && (
          <div
            className="w-4 h-4 rounded-sm shrink-0 ml-1"
            style={{ backgroundColor: selectedCompany.brandColor }}
          />
        )}
        <span className="flex-1 text-sm font-bold text-foreground truncate pl-1">
          {selectedCompany?.name ?? t("sidebar.select_company")}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground shrink-0"
          onClick={openSearch}
        >
          <Search className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground shrink-0"
          onClick={openAppSettings}
        >
          <Settings className="h-4 w-4" />
        </Button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto scrollbar-auto-hide flex flex-col gap-4 px-3 py-2">
        <div className="flex flex-col gap-0.5">
          {/* New Issue button aligned with nav items */}
          <button
            onClick={() => openNewIssue()}
            className="flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
          >
            <SquarePen className="h-4 w-4 shrink-0" />
            <span className="truncate">{t("sidebar.new_issue")}</span>
          </button>
          <SidebarNavItem to="/dashboard" label={t("sidebar.dashboard")} icon={LayoutDashboard} liveCount={liveRunCount} />
          <SidebarNavItem
            to="/inbox"
            label={t("sidebar.inbox")}
            icon={Inbox}
            badge={sidebarBadges?.inbox}
            badgeTone={sidebarBadges?.failedRuns ? "danger" : "default"}
            alert={(sidebarBadges?.failedRuns ?? 0) > 0}
          />
        </div>

        <SidebarSection label={t("sidebar.work")}>
          <SidebarNavItem to="/issues" label={t("sidebar.issues")} icon={CircleDot} />
          <SidebarNavItem to="/goals" label={t("sidebar.goals")} icon={Target} />
          <SidebarNavItem to="/meetings" label={t("sidebar.meetings")} icon={Users} />
        </SidebarSection>

        <SidebarProjects />

        <SidebarAgents />

        <SidebarSection label={t("sidebar.company")}>
          <button
            onClick={() => navigate("/companies")}
            className="flex items-center gap-2.5 px-3 py-2 w-full text-[13px] font-medium text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{t("sidebar.companies")}</span>
          </button>
          <SidebarNavItem to="/org" label={t("sidebar.org")} icon={Network} />
          <SidebarNavItem to="/documents" label={t("sidebar.documents")} icon={FileText} />
          <SidebarNavItem to="/skills" label={t("sidebar.skills")} icon={Puzzle} />
          <SidebarNavItem to="/costs" label={t("sidebar.costs")} icon={DollarSign} />
          <SidebarNavItem to="/schedules" label={t("sidebar.schedules")} icon={Clock} />
          <SidebarNavItem to="/activity" label={t("sidebar.activity")} icon={History} />
          <SidebarNavItem to="/company/settings" label={t("sidebar.settings")} icon={Settings} />
        </SidebarSection>
      </nav>

      {/* Language switcher at bottom */}
      <div className="shrink-0 px-3 py-2 border-t border-border">
        <LanguageSwitcher />
      </div>
    </aside>
  );
}
