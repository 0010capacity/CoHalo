import { useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { agentsApi } from "@/api/agents";
import { queryKeys } from "@/lib/queryKeys";
import { InlineEditor } from "./InlineEditor";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronDown, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { AGENT_ROLES, AGENT_ROLE_LABELS, type Agent, type AgentRole } from "@/lib/shared";
import { Identity } from "./Identity";

interface AgentInlineFieldsProps {
  agent: Agent;
  agents: Agent[];
  companyId?: string;
}

const inputClass = "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";

export function AgentInlineFields({ agent, agents, companyId }: AgentInlineFieldsProps) {
  const queryClient = useQueryClient();

  const updateAgent = useMutation({
    mutationFn: (data: Record<string, unknown>) => agentsApi.update(agent.id, data, companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.urlKey) });
      if (companyId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
      }
    },
  });

  const availableReports = useMemo(() => {
    return agents.filter(
      (a) => a.id !== agent.id && a.status !== "terminated"
    );
  }, [agents, agent.id]);

  const reportsToAgent = useMemo(() => {
    return agents.find((a) => a.id === agent.reportsTo);
  }, [agents, agent.reportsTo]);

  const handleSaveName = (name: string) => {
    updateAgent.mutate({ name });
  };

  const handleSaveTitle = (title: string) => {
    updateAgent.mutate({ title: title || null });
  };

  const handleSelectRole = (role: AgentRole) => {
    updateAgent.mutate({ role });
  };

  const handleSelectReportsTo = (reportsTo: string | null) => {
    updateAgent.mutate({ reportsTo });
  };

  return (
    <div className="space-y-4">
      {/* Name */}
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Name</label>
        <InlineEditor
          value={agent.name}
          onSave={handleSaveName}
          as="h2"
          className="text-xl font-bold"
          placeholder="Agent name"
        />
      </div>

      {/* Title */}
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Title</label>
        <InlineEditor
          value={agent.title ?? ""}
          onSave={handleSaveTitle}
          placeholder="e.g. VP of Engineering"
          className="text-sm"
        />
      </div>

      {/* Role and Reports To in a row */}
      <div className="flex flex-wrap gap-4">
        {/* Role */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Role</label>
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors min-w-[140px] justify-between">
                <span>{AGENT_ROLE_LABELS[agent.role as AgentRole] ?? agent.role}</span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-48 p-1" align="start">
              {AGENT_ROLES.map((role) => (
                <button
                  key={role}
                  className={cn(
                    "flex items-center w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                    role === agent.role && "bg-accent"
                  )}
                  onClick={() => handleSelectRole(role)}
                >
                  {AGENT_ROLE_LABELS[role]}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>

        {/* Reports To */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Reports to</label>
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors min-w-[180px] justify-between">
                {reportsToAgent ? (
                  <span className="truncate">{reportsToAgent.name}</span>
                ) : (
                  <span className="text-muted-foreground">Nobody (top-level)</span>
                )}
                <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-1" align="start">
              <button
                className={cn(
                  "flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                  !agent.reportsTo && "bg-accent"
                )}
                onClick={() => handleSelectReportsTo(null)}
              >
                <span className="text-muted-foreground">Nobody (top-level)</span>
              </button>
              {availableReports.length > 0 && (
                <div className="border-t border-border mt-1 pt-1">
                  {availableReports.map((a) => (
                    <button
                      key={a.id}
                      className={cn(
                        "flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                        a.id === agent.reportsTo && "bg-accent"
                      )}
                      onClick={() => handleSelectReportsTo(a.id)}
                    >
                      <User className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span className="truncate">{a.name}</span>
                      <span className="text-xs text-muted-foreground ml-auto">
                        {AGENT_ROLE_LABELS[a.role as AgentRole] ?? a.role}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}
