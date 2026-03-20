import { and, eq, count } from "drizzle-orm";
import type { Db } from "@cohalo/db";
import {
  companies,
  agents,
  agentApiKeys,
  agentRuntimeState,
  agentTaskSessions,
  agentWakeupRequests,
  agentConfigRevisions,
  issues,
  issueComments,
  issueLabels,
  issueApprovals,
  issueReadStates,
  issueAttachments,
  labels,
  projects,
  projectWorkspaces,
  projectGoals,
  goals,
  heartbeatRuns,
  heartbeatRunEvents,
  costEvents,
  approvalComments,
  approvals,
  activityLog,
  companySecrets,
  joinRequests,
  invites,
  principalPermissionGrants,
  companyMemberships,
  assets,
  meetings,
  chatMessages,
  oauthAccounts,
  oauthDeviceCodes,
  messengerChannels,
  messengerSessions,
  messengerReceiverState,
  inboxMessages,
} from "@cohalo/db";
import { COMPANY_TEMPLATE_KEYS, type CompanyTemplateKey } from "@cohalo/shared";
import { conflict } from "../errors.js";

const TEMPLATE_SEED_PROFILES: Record<CompanyTemplateKey, { ceoName: string; secretaryName: string }> = {
  balanced_startup: { ceoName: "CEO", secretaryName: "Secretary" },
  assistant_led_ops: { ceoName: "CEO", secretaryName: "Chief Assistant" },
  engineering_first: { ceoName: "Founding CEO", secretaryName: "Ops Secretary" },
};

export function companyService(db: Db) {
  const ISSUE_PREFIX_FALLBACK = "CMP";

  function deriveIssuePrefixBase(name: string) {
    const normalized = name.toUpperCase().replace(/[^A-Z]/g, "");
    return normalized.slice(0, 3) || ISSUE_PREFIX_FALLBACK;
  }

  function suffixForAttempt(attempt: number) {
    if (attempt <= 1) return "";
    return "A".repeat(attempt - 1);
  }

  function isIssuePrefixConflict(error: unknown) {
    if (error instanceof Error && error.message.includes("companies_issue_prefix_idx")) {
      return true;
    }
    const constraint = typeof error === "object" && error !== null && "constraint" in error
      ? (error as { constraint?: string }).constraint
      : typeof error === "object" && error !== null && "constraint_name" in error
        ? (error as { constraint_name?: string }).constraint_name
        : undefined;
    return typeof error === "object"
      && error !== null
      && "code" in error
      && (error as { code?: string }).code === "23505"
      && constraint === "companies_issue_prefix_idx";
  }

  async function createCompanyWithUniquePrefix(data: typeof companies.$inferInsert) {
    const base = deriveIssuePrefixBase(data.name);
    let suffix = 1;
    while (suffix < 10000) {
      const candidate = `${base}${suffixForAttempt(suffix)}`;
      try {
        const rows = await db
          .insert(companies)
          .values({ ...data, issuePrefix: candidate })
          .returning();
        return rows[0];
      } catch (error) {
        if (!isIssuePrefixConflict(error)) throw error;
      }
      suffix += 1;
    }
    throw new Error("Unable to allocate unique issue prefix");
  }

  return {
    list: () => db.select().from(companies),

    getById: (id: string) =>
      db
        .select()
        .from(companies)
        .where(eq(companies.id, id))
        .then((rows) => rows[0] ?? null),

    create: async (data: typeof companies.$inferInsert) => createCompanyWithUniquePrefix(data),

    createWithTemplateSeed: async (
      data: typeof companies.$inferInsert,
      seedInput?: {
        enabled: boolean;
        adapterType: string;
        ceoAdapterConfig: Record<string, unknown>;
        secretaryAdapterType?: string;
        secretaryAdapterConfig?: Record<string, unknown>;
      },
    ) => {
      return db.transaction(async (tx) => {
        const base = deriveIssuePrefixBase(data.name);
        let suffix = 1;
        let company: typeof companies.$inferSelect | null = null;
        while (suffix < 10000 && !company) {
          const candidate = `${base}${suffixForAttempt(suffix)}`;
          try {
            const rows = await tx
              .insert(companies)
              .values({ ...data, issuePrefix: candidate })
              .returning();
            company = rows[0] ?? null;
          } catch (error) {
            if (!isIssuePrefixConflict(error)) throw error;
          }
          suffix += 1;
        }
        if (!company) throw new Error("Unable to allocate unique issue prefix");

        if (!seedInput?.enabled) {
          return {
            company,
            seeded: null as { ceoAgentId: string; secretaryAgentId: string } | null,
          };
        }

        const templateKey = COMPANY_TEMPLATE_KEYS.includes(company.templateKey as CompanyTemplateKey)
          ? (company.templateKey as CompanyTemplateKey)
          : "balanced_startup";
        const profile = TEMPLATE_SEED_PROFILES[templateKey] ?? TEMPLATE_SEED_PROFILES.balanced_startup;

        const existingCeo = await tx
          .select()
          .from(agents)
          .where(and(eq(agents.companyId, company.id), eq(agents.role, "ceo")))
          .then((rows) => rows[0] ?? null);

        const existingSecretary = await tx
          .select()
          .from(agents)
          .where(and(eq(agents.companyId, company.id), eq(agents.role, "secretary")))
          .then((rows) => rows[0] ?? null);

        const ceo = existingCeo ?? (
          await tx
            .insert(agents)
            .values({
              companyId: company.id,
              name: profile.ceoName,
              role: "ceo",
              status: "idle",
              adapterType: seedInput.adapterType,
              adapterConfig: seedInput.ceoAdapterConfig,
              runtimeConfig: {
                heartbeat: {
                  enabled: true,
                  intervalSec: 3600,
                  wakeOnDemand: true,
                  cooldownSec: 10,
                  maxConcurrentRuns: 1,
                },
              },
              permissions: { canCreateAgents: true },
              metadata: { seededByTemplate: templateKey, seedRole: "ceo" },
            })
            .returning()
            .then((rows) => rows[0]!)
        );

        const secretary = existingSecretary ?? (
          await tx
            .insert(agents)
            .values({
              companyId: company.id,
              name: profile.secretaryName,
              role: "secretary",
              reportsTo: ceo.id,
              status: "idle",
              adapterType: seedInput.secretaryAdapterType ?? seedInput.adapterType,
              adapterConfig: seedInput.secretaryAdapterConfig ?? seedInput.ceoAdapterConfig,
              runtimeConfig: {
                heartbeat: {
                  enabled: true,
                  intervalSec: 3600,
                  wakeOnDemand: true,
                  cooldownSec: 10,
                  maxConcurrentRuns: 1,
                },
              },
              metadata: { seededByTemplate: templateKey, seedRole: "secretary" },
            })
            .returning()
            .then((rows) => rows[0]!)
        );

        return {
          company,
          seeded: {
            ceoAgentId: ceo.id,
            secretaryAgentId: secretary.id,
          },
        };
      });
    },

    seedTemplateAgents: async (
      companyId: string,
      input: {
        templateKey: CompanyTemplateKey;
        adapterType: string;
        ceoAdapterConfig: Record<string, unknown>;
        secretaryAdapterType?: string;
        secretaryAdapterConfig?: Record<string, unknown>;
      },
    ) => {
      const profile = TEMPLATE_SEED_PROFILES[input.templateKey] ?? TEMPLATE_SEED_PROFILES.balanced_startup;
      const resolvedTemplateKey = COMPANY_TEMPLATE_KEYS.includes(input.templateKey)
        ? input.templateKey
        : "balanced_startup";

      return db.transaction(async (tx) => {
        const existingCeo = await tx
          .select({ id: agents.id })
          .from(agents)
          .where(and(eq(agents.companyId, companyId), eq(agents.role, "ceo")))
          .then((rows) => rows[0] ?? null);
        if (existingCeo) {
          throw conflict("Template seed skipped: CEO already exists for this company");
        }

        const existingSecretary = await tx
          .select({ id: agents.id })
          .from(agents)
          .where(and(eq(agents.companyId, companyId), eq(agents.role, "secretary")))
          .then((rows) => rows[0] ?? null);
        if (existingSecretary) {
          throw conflict("Template seed skipped: Secretary already exists for this company");
        }

        const ceoRows = await tx
          .insert(agents)
          .values({
            companyId,
            name: profile.ceoName,
            role: "ceo",
            status: "idle",
            adapterType: input.adapterType,
            adapterConfig: input.ceoAdapterConfig,
            runtimeConfig: {
              heartbeat: {
                enabled: true,
                intervalSec: 3600,
                wakeOnDemand: true,
                cooldownSec: 10,
                maxConcurrentRuns: 1,
              },
            },
            permissions: { canCreateAgents: true },
            metadata: { seededByTemplate: resolvedTemplateKey, seedRole: "ceo" },
          })
          .returning();
        const ceo = ceoRows[0]!;

        const secretaryRows = await tx
          .insert(agents)
          .values({
            companyId,
            name: profile.secretaryName,
            role: "secretary",
            reportsTo: ceo.id,
            status: "idle",
            adapterType: input.secretaryAdapterType ?? input.adapterType,
            adapterConfig: input.secretaryAdapterConfig ?? input.ceoAdapterConfig,
            runtimeConfig: {
              heartbeat: {
                enabled: true,
                intervalSec: 3600,
                wakeOnDemand: true,
                cooldownSec: 10,
                maxConcurrentRuns: 1,
              },
            },
            metadata: { seededByTemplate: resolvedTemplateKey, seedRole: "secretary" },
          })
          .returning();

        return {
          ceo: ceo,
          secretary: secretaryRows[0]!,
        };
      });
    },

    update: (id: string, data: Partial<typeof companies.$inferInsert>) =>
      db
        .update(companies)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(companies.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    archive: (id: string) =>
      db
        .update(companies)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(companies.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    restore: (id: string) =>
      db
        .update(companies)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(companies.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    remove: (id: string) =>
      db.transaction(async (tx) => {
        // Delete from child tables in dependency order

        // OAuth tables (only those with companyId)
        await tx.delete(oauthDeviceCodes).where(eq(oauthDeviceCodes.companyId, id));
        await tx.delete(oauthAccounts).where(eq(oauthAccounts.companyId, id));

        // Messenger tables
        await tx.delete(inboxMessages).where(eq(inboxMessages.companyId, id));
        await tx.delete(messengerReceiverState).where(eq(messengerReceiverState.companyId, id));
        await tx.delete(messengerSessions).where(eq(messengerSessions.companyId, id));
        await tx.delete(messengerChannels).where(eq(messengerChannels.companyId, id));

        // Meeting tables (meetingMessages and meetingParticipants cascade from meetings)
        await tx.delete(meetings).where(eq(meetings.companyId, id));

        // Chat
        await tx.delete(chatMessages).where(eq(chatMessages.companyId, id));

        // Agent runtime tables
        await tx.delete(heartbeatRunEvents).where(eq(heartbeatRunEvents.companyId, id));
        await tx.delete(agentTaskSessions).where(eq(agentTaskSessions.companyId, id));
        await tx.delete(activityLog).where(eq(activityLog.companyId, id));
        await tx.delete(heartbeatRuns).where(eq(heartbeatRuns.companyId, id));
        await tx.delete(agentWakeupRequests).where(eq(agentWakeupRequests.companyId, id));
        await tx.delete(agentApiKeys).where(eq(agentApiKeys.companyId, id));
        await tx.delete(agentRuntimeState).where(eq(agentRuntimeState.companyId, id));
        await tx.delete(agentConfigRevisions).where(eq(agentConfigRevisions.companyId, id));

        // Issue-related tables
        await tx.delete(issueAttachments).where(eq(issueAttachments.companyId, id));
        await tx.delete(issueReadStates).where(eq(issueReadStates.companyId, id));
        await tx.delete(issueApprovals).where(eq(issueApprovals.companyId, id));
        await tx.delete(issueLabels).where(eq(issueLabels.companyId, id));
        await tx.delete(issueComments).where(eq(issueComments.companyId, id));

        // Cost and approval tables
        await tx.delete(costEvents).where(eq(costEvents.companyId, id));
        await tx.delete(approvalComments).where(eq(approvalComments.companyId, id));
        await tx.delete(approvals).where(eq(approvals.companyId, id));

        // Company secrets (companySecretVersions cascade from companySecrets)
        await tx.delete(companySecrets).where(eq(companySecrets.companyId, id));

        // Access control
        await tx.delete(joinRequests).where(eq(joinRequests.companyId, id));
        await tx.delete(invites).where(eq(invites.companyId, id));
        await tx.delete(principalPermissionGrants).where(eq(principalPermissionGrants.companyId, id));
        await tx.delete(companyMemberships).where(eq(companyMemberships.companyId, id));

        // Project-related tables
        await tx.delete(projectGoals).where(eq(projectGoals.companyId, id));
        await tx.delete(projectWorkspaces).where(eq(projectWorkspaces.companyId, id));

        // Core entities
        await tx.delete(issues).where(eq(issues.companyId, id));
        await tx.delete(labels).where(eq(labels.companyId, id));
        await tx.delete(goals).where(eq(goals.companyId, id));
        await tx.delete(projects).where(eq(projects.companyId, id));
        await tx.delete(assets).where(eq(assets.companyId, id));
        // agentSkills cascade from agents
        await tx.delete(agents).where(eq(agents.companyId, id));

        // Finally delete the company
        const rows = await tx
          .delete(companies)
          .where(eq(companies.id, id))
          .returning();
        return rows[0] ?? null;
      }),

    stats: () =>
      Promise.all([
        db
          .select({ companyId: agents.companyId, count: count() })
          .from(agents)
          .groupBy(agents.companyId),
        db
          .select({ companyId: issues.companyId, count: count() })
          .from(issues)
          .groupBy(issues.companyId),
      ]).then(([agentRows, issueRows]) => {
        const result: Record<string, { agentCount: number; issueCount: number }> = {};
        for (const row of agentRows) {
          result[row.companyId] = { agentCount: row.count, issueCount: 0 };
        }
        for (const row of issueRows) {
          if (result[row.companyId]) {
            result[row.companyId].issueCount = row.count;
          } else {
            result[row.companyId] = { agentCount: 0, issueCount: row.count };
          }
        }
        return result;
      }),
  };
}
