export const queryKeys = {
  companies: {
    all: ["companies"] as const,
    detail: (id: string) => ["companies", id] as const,
    stats: ["companies", "stats"] as const,
  },
  agents: {
    list: (companyId: string) => ["agents", companyId] as const,
    detail: (id: string) => ["agents", "detail", id] as const,
    runtimeState: (id: string) => ["agents", "runtime-state", id] as const,
    taskSessions: (id: string) => ["agents", "task-sessions", id] as const,
    configRevisions: (agentId: string) => ["agents", "config-revisions", agentId] as const,
    adapterModels: (companyId: string, adapterType: string) =>
      ["agents", companyId, "adapter-models", adapterType] as const,
  },
  agentSkills: (agentId: string) => ["agent-skills", agentId] as const,
  skills: {
    all: ["skills"] as const,
    category: (category: string) => ["skills", category] as const,
  },
  issues: {
    list: (companyId: string) => ["issues", companyId] as const,
    search: (companyId: string, q: string, projectId?: string) =>
      ["issues", companyId, "search", q, projectId ?? "__all-projects__"] as const,
    listAssignedToMe: (companyId: string) => ["issues", companyId, "assigned-to-me"] as const,
    listTouchedByMe: (companyId: string) => ["issues", companyId, "touched-by-me"] as const,
    listUnreadTouchedByMe: (companyId: string) => ["issues", companyId, "unread-touched-by-me"] as const,
    labels: (companyId: string) => ["issues", companyId, "labels"] as const,
    listByProject: (companyId: string, projectId: string) =>
      ["issues", companyId, "project", projectId] as const,
    detail: (id: string) => ["issues", "detail", id] as const,
    comments: (issueId: string) => ["issues", "comments", issueId] as const,
    attachments: (issueId: string) => ["issues", "attachments", issueId] as const,
    activity: (issueId: string) => ["issues", "activity", issueId] as const,
    runs: (issueId: string) => ["issues", "runs", issueId] as const,
    approvals: (issueId: string) => ["issues", "approvals", issueId] as const,
    liveRuns: (issueId: string) => ["issues", "live-runs", issueId] as const,
    activeRun: (issueId: string) => ["issues", "active-run", issueId] as const,
  },
  projects: {
    list: (companyId: string) => ["projects", companyId] as const,
    detail: (id: string) => ["projects", "detail", id] as const,
  },
  goals: {
    list: (companyId: string) => ["goals", companyId] as const,
    detail: (id: string) => ["goals", "detail", id] as const,
  },
  approvals: {
    list: (companyId: string, status?: string) =>
      ["approvals", companyId, status] as const,
    detail: (approvalId: string) => ["approvals", "detail", approvalId] as const,
    comments: (approvalId: string) => ["approvals", "comments", approvalId] as const,
    issues: (approvalId: string) => ["approvals", "issues", approvalId] as const,
  },
  access: {
    joinRequests: (companyId: string, status: string = "pending_approval") =>
      ["access", "join-requests", companyId, status] as const,
    invite: (token: string) => ["access", "invite", token] as const,
  },
  auth: {
    session: ["auth", "session"] as const,
  },
  health: ["health"] as const,
  secrets: {
    list: (companyId: string) => ["secrets", companyId] as const,
    providers: (companyId: string) => ["secret-providers", companyId] as const,
  },
  dashboard: (companyId: string) => ["dashboard", companyId] as const,
  sidebarBadges: (companyId: string) => ["sidebar-badges", companyId] as const,
  activity: (companyId: string) => ["activity", companyId] as const,
  costs: (companyId: string, from?: string, to?: string) =>
    ["costs", companyId, from, to] as const,
  heartbeats: (companyId: string, agentId?: string) =>
    ["heartbeats", companyId, agentId] as const,
  liveRuns: (companyId: string) => ["live-runs", companyId] as const,
  runIssues: (runId: string) => ["run-issues", runId] as const,
  org: (companyId: string) => ["org", companyId] as const,
  meetings: {
    all: ["meetings"] as const,
    list: (companyId: string) => ["meetings", companyId] as const,
    detail: (meetingId: string) => ["meetings", "detail", meetingId] as const,
    messages: (meetingId: string) => ["meetings", "messages", meetingId] as const,
  },
  chat: {
    messages: (companyId: string) => ["chat", companyId] as const,
  },
  advisories: (companyId: string) => ["advisories", companyId] as const,
  advisory: (advisoryId: string) => ["advisories", "detail", advisoryId] as const,
};

// Add list method to advisoriesApi namespace
export const advisoriesKeys = {
  list: (companyId: string) => ["advisories", companyId] as const,
  detail: (advisoryId: string) => ["advisories", "detail", advisoryId] as const,
};

export const documentsKeys = {
  list: (companyId: string) => ["documents", companyId] as const,
  detail: (companyId: string, id: string) => ["documents", companyId, id] as const,
  folders: (companyId: string, parentPath?: string) =>
    ["documents", companyId, "folders", parentPath ?? ""] as const,
  search: (companyId: string, query: string) =>
    ["documents", companyId, "search", query] as const,
  versions: (companyId: string, id: string) =>
    ["documents", companyId, id, "versions"] as const,
};

export const scheduledTasksKeys = {
  list: (companyId: string) => ["scheduled-tasks", companyId] as const,
  detail: (id: string) => ["scheduled-tasks", "detail", id] as const,
};

export const analysisKeys = {
  workflows: {
    list: (companyId: string) => ["analysis", "workflows", companyId] as const,
    detail: (id: string) => ["analysis", "workflows", "detail", id] as const,
  },
  runs: {
    list: (companyId: string) => ["analysis", "runs", companyId] as const,
    detail: (id: string) => ["analysis", "runs", "detail", id] as const,
    steps: (runId: string) => ["analysis", "runs", "steps", runId] as const,
  },
};
