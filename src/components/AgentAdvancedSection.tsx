import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agentsApi } from "@/api/agents";
import { secretsApi } from "@/api/secrets";
import { queryKeys } from "@/lib/queryKeys";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCompany } from "@/context/CompanyContext";
import {
  DraftInput,
  DraftNumberInput,
  ToggleField,
  ToggleWithNumber,
  help,
} from "./agent-config-primitives";
import { EnvVarEditor } from "./EnvVarEditor";
import type { Agent, EnvBinding } from "@/lib/shared";

const inputClass =
  "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";

interface AgentAdvancedSectionProps {
  agent: Agent;
  companyId?: string;
}

export function AgentAdvancedSection({ agent, companyId }: AgentAdvancedSectionProps) {
  const queryClient = useQueryClient();
  const { selectedCompanyId } = useCompany();
  const effectiveCompanyId = companyId ?? selectedCompanyId;
  const [open, setOpen] = useState(false);

  const config = (agent.adapterConfig ?? {}) as Record<string, unknown>;
  const runtimeConfig = (agent.runtimeConfig ?? {}) as Record<string, unknown>;
  const heartbeat = (runtimeConfig.heartbeat ?? {}) as Record<string, unknown>;

  // Fetch secrets for env var editor
  const { data: availableSecrets = [] } = useQuery({
    queryKey: effectiveCompanyId ? queryKeys.secrets.list(effectiveCompanyId) : ["secrets", "none"],
    queryFn: () => secretsApi.list(effectiveCompanyId!),
    enabled: Boolean(effectiveCompanyId),
  });

  const updateAgent = useMutation({
    mutationFn: (data: Record<string, unknown>) => agentsApi.update(agent.id, data, effectiveCompanyId ?? undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.urlKey) });
      if (effectiveCompanyId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(effectiveCompanyId) });
      }
    },
  });

  const updatePermissions = useMutation({
    mutationFn: (canCreateAgents: boolean) =>
      agentsApi.updatePermissions(agent.id, { canCreateAgents }, effectiveCompanyId ?? undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.urlKey) });
      if (effectiveCompanyId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(effectiveCompanyId) });
      }
    },
  });

  const handleUpdateAdapterConfig = (key: string, value: unknown) => {
    updateAgent.mutate({ adapterConfig: { ...config, [key]: value } });
  };

  const handleUpdateHeartbeat = (key: string, value: unknown) => {
    updateAgent.mutate({
      runtimeConfig: {
        ...runtimeConfig,
        heartbeat: { ...heartbeat, [key]: value },
      },
    });
  };

  const handleUpdatePermissions = (canCreateAgents: boolean) => {
    updatePermissions.mutate(canCreateAgents);
  };

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        className="flex items-center gap-2 w-full px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-accent/30 transition-colors"
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <ChevronDown className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
        Advanced Settings
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-6 border-t border-border pt-4">
          {/* Run Policy */}
          <div className="space-y-3">
            <h4 className="text-xs font-medium text-muted-foreground">Run Policy</h4>
            <div className="space-y-3">
              <ToggleWithNumber
                label="Heartbeat on interval"
                hint={help.heartbeatInterval}
                checked={heartbeat.enabled !== false}
                onCheckedChange={(v) => handleUpdateHeartbeat("enabled", v)}
                number={Number(heartbeat.intervalSec ?? 300)}
                onNumberChange={(v) => handleUpdateHeartbeat("intervalSec", v)}
                numberLabel="sec"
                numberPrefix="Run heartbeat every"
                numberHint={help.intervalSec}
                showNumber={heartbeat.enabled !== false}
              />
              <ToggleField
                label="Wake on demand"
                hint={help.wakeOnDemand}
                checked={heartbeat.wakeOnDemand !== false}
                onChange={(v) => handleUpdateHeartbeat("wakeOnDemand", v)}
              />
              <div className="flex flex-wrap gap-4">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Cooldown (sec)</label>
                  <DraftNumberInput
                    value={Number(heartbeat.cooldownSec ?? 10)}
                    onCommit={(v) => handleUpdateHeartbeat("cooldownSec", v)}
                    immediate
                    className={cn(inputClass, "w-24")}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Max concurrent runs</label>
                  <DraftNumberInput
                    value={Number(heartbeat.maxConcurrentRuns ?? 1)}
                    onCommit={(v) => handleUpdateHeartbeat("maxConcurrentRuns", v)}
                    immediate
                    className={cn(inputClass, "w-24")}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Timeout settings */}
          <div className="space-y-3">
            <h4 className="text-xs font-medium text-muted-foreground">Timeouts</h4>
            <div className="flex flex-wrap gap-4">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Timeout (sec)</label>
                <DraftNumberInput
                  value={Number(config.timeoutSec ?? 0)}
                  onCommit={(v) => handleUpdateAdapterConfig("timeoutSec", v)}
                  immediate
                  className={cn(inputClass, "w-24")}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Interrupt grace period (sec)</label>
                <DraftNumberInput
                  value={Number(config.graceSec ?? 15)}
                  onCommit={(v) => handleUpdateAdapterConfig("graceSec", v)}
                  immediate
                  className={cn(inputClass, "w-24")}
                />
              </div>
            </div>
          </div>

          {/* Environment variables */}
          <div className="space-y-3">
            <h4 className="text-xs font-medium text-muted-foreground">Environment Variables</h4>
            <EnvVarEditor
              value={(config.env ?? {}) as Record<string, EnvBinding>}
              secrets={availableSecrets}
              onCreateSecret={async (name, value) => {
                if (!effectiveCompanyId) throw new Error("No company selected");
                const created = await secretsApi.create(effectiveCompanyId, { name, value });
                queryClient.invalidateQueries({ queryKey: queryKeys.secrets.list(effectiveCompanyId) });
                return created;
              }}
              onChange={(env) => handleUpdateAdapterConfig("env", env)}
            />
          </div>

          {/* Permissions */}
          <div className="space-y-3">
            <h4 className="text-xs font-medium text-muted-foreground">Permissions</h4>
            <ToggleField
              label="Can create new agents"
              checked={agent.permissions?.canCreateAgents ?? false}
              onChange={handleUpdatePermissions}
            />
          </div>
        </div>
      )}
    </div>
  );
}
