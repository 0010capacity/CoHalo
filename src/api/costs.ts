import type { CostSummary, CostByAgent } from "@/lib/shared";
import { isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface CostByProject {
  projectId: string | null;
  projectName: string | null;
  costCents: number;
  inputTokens: number;
  outputTokens: number;
}

export interface CostByProvider {
  provider: string;
  model: string;
  costCents: number;
  inputTokens: number;
  outputTokens: number;
  eventCount: number;
}

export interface ListCostEventsFilter {
  companyId: string;
  agentId?: string;
  provider?: string;
  model?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
}

export interface CreateCostEventInput {
  companyId: string;
  agentId?: string;
  heartbeatRunId?: string;
  provider: string;
  model: string;
  billingType?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
  costCents?: number;
  currency?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
}

export interface CostEvent {
  id: string;
  companyId: string;
  agentId: string | null;
  heartbeatRunId: string | null;
  provider: string;
  model: string;
  billingType: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  costCents: number;
  currency: string;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  createdAt: string;
}

function dateParams(from?: string, to?: string): string {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const costsApi = {
  list: (filter: ListCostEventsFilter) => {
    if (isTauri()) {
      return invoke<CostEvent[]>("list_cost_events", { filter });
    }
    // HTTP fallback - construct query params
    const params = new URLSearchParams();
    params.set("company_id", filter.companyId);
    if (filter.agentId) params.set("agent_id", filter.agentId);
    if (filter.provider) params.set("provider", filter.provider);
    if (filter.model) params.set("model", filter.model);
    if (filter.fromDate) params.set("from_date", filter.fromDate);
    if (filter.toDate) params.set("to_date", filter.toDate);
    if (filter.limit) params.set("limit", String(filter.limit));
    if (filter.offset) params.set("offset", String(filter.offset));
    return fetch(`/api/costs?${params.toString()}`).then(r => r.json());
  },

  summary: (companyId: string, from?: string, to?: string) => {
    if (isTauri()) {
      return invoke<CostSummary>("get_cost_summary", {
        companyId,
        fromDate: from ?? null,
        toDate: to ?? null,
      });
    }
    return fetch(`/api/companies/${companyId}/costs/summary${dateParams(from, to)}`)
      .then(r => r.json());
  },

  byAgent: (companyId: string, from?: string, to?: string) => {
    if (isTauri()) {
      return invoke<CostByAgent[]>("get_cost_by_agent", {
        companyId,
        fromDate: from ?? null,
        toDate: to ?? null,
      });
    }
    return fetch(`/api/companies/${companyId}/costs/by-agent${dateParams(from, to)}`)
      .then(r => r.json());
  },

  byProject: (companyId: string, from?: string, to?: string) => {
    if (isTauri()) {
      return invoke<CostByProject[]>("get_cost_by_project", {
        companyId,
        fromDate: from ?? null,
        toDate: to ?? null,
      });
    }
    return fetch(`/api/companies/${companyId}/costs/by-project${dateParams(from, to)}`)
      .then(r => r.json());
  },

  byProviderModel: (companyId: string, from?: string, to?: string) => {
    if (isTauri()) {
      return invoke<CostByProvider[]>("get_cost_by_provider_model", {
        companyId,
        fromDate: from ?? null,
        toDate: to ?? null,
      });
    }
    return fetch(`/api/companies/${companyId}/costs/by-provider-model${dateParams(from, to)}`)
      .then(r => r.json());
  },

  windowSpend: (companyId: string, windowDays: number) => {
    if (isTauri()) {
      return invoke<CostSummary>("get_window_spend", {
        companyId,
        windowDays,
      });
    }
    return fetch(`/api/companies/${companyId}/costs/window/${windowDays}`)
      .then(r => r.json());
  },

  create: (input: CreateCostEventInput) => {
    if (isTauri()) {
      return invoke<CostEvent>("create_cost_event", {
        input: {
          company_id: input.companyId,
          agent_id: input.agentId ?? null,
          heartbeat_run_id: input.heartbeatRunId ?? null,
          provider: input.provider,
          model: input.model,
          billing_type: input.billingType ?? null,
          input_tokens: input.inputTokens ?? null,
          output_tokens: input.outputTokens ?? null,
          cache_read_tokens: input.cacheReadTokens ?? null,
          cache_creation_tokens: input.cacheCreationTokens ?? null,
          cost_cents: input.costCents ?? null,
          currency: input.currency ?? null,
          context_window: input.contextWindow ?? null,
          max_output_tokens: input.maxOutputTokens ?? null,
        },
      });
    }
    return fetch("/api/costs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }).then(r => r.json());
  },
};
