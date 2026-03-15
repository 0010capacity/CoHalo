import { api } from "./client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecryptedOAuthToken {
  id: string;
  provider: "github" | "google_antigravity";
  source: string | null;
  label: string | null;
  email: string | null;
  scope: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  status: "active" | "disabled";
  priority: number;
  modelOverride: string | null;
  failureCount: number;
  lastError: string | null;
  lastErrorAt: Date | null;
  lastSuccessAt: Date | null;
}

export interface OAuthProviderStatus {
  connected: boolean;
  detected: boolean;
  executionReady: boolean;
  requiresWebOAuth: boolean;
  source: string | null;
  email: string | null;
  scope: string | null;
  expiresAt: Date | null;
  webConnectable: boolean;
  hasRefreshToken: boolean;
  accounts: DecryptedOAuthToken[];
}

export interface OAuthStatus {
  storageReady: boolean;
  providers: {
    "github-copilot": OAuthProviderStatus;
    antigravity: OAuthProviderStatus;
  };
}

export interface DeviceCodeStartResponse {
  stateId: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export type DevicePollStatus =
  | "pending"
  | "complete"
  | "expired"
  | "denied"
  | "slow_down"
  | "error";

export interface DevicePollResponse {
  status: DevicePollStatus;
  email?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export const oauthApi = {
  /**
   * Get OAuth status for all providers
   */
  async getStatus(): Promise<OAuthStatus> {
    const response = await api.get<OAuthStatus>("/oauth/status");
    return response;
  },

  /**
   * Start OAuth flow for a provider
   * Returns the authorization URL to redirect to
   */
  startFlow(provider: "github-copilot" | "antigravity", redirectTo?: string): string {
    const params = new URLSearchParams({ provider });
    if (redirectTo) params.set("redirect_to", redirectTo);
    return `/api/oauth/start?${params.toString()}`;
  },

  /**
   * Start GitHub device code flow
   */
  async startDeviceCode(): Promise<DeviceCodeStartResponse> {
    const response = await api.post<DeviceCodeStartResponse>(
      "/oauth/github-copilot/device-start",
      {}
    );
    return response;
  },

  /**
   * Poll for device code completion
   */
  async pollDeviceCode(stateId: string): Promise<DevicePollResponse> {
    const response = await api.post<DevicePollResponse>(
      "/oauth/github-copilot/device-poll",
      { stateId }
    );
    return response;
  },

  /**
   * Disconnect OAuth account
   */
  async disconnect(
    provider: "github-copilot" | "antigravity",
    accountId?: string
  ): Promise<void> {
    await api.post("/oauth/disconnect", { provider, account_id: accountId });
  },

  /**
   * Refresh OAuth token (Antigravity only)
   */
  async refresh(
    provider: "antigravity",
    accountId?: string
  ): Promise<{ ok: boolean; expiresAt: Date | null; accountId: string }> {
    const response = await api.post<{
      ok: boolean;
      expires_at: string | null;
      account_id: string;
    }>("/oauth/refresh", { provider, account_id: accountId });
    return {
      ok: response.ok,
      expiresAt: response.expires_at ? new Date(response.expires_at) : null,
      accountId: response.account_id,
    };
  },

  /**
   * Activate/deactivate OAuth account
   */
  async activateAccount(
    provider: "github-copilot" | "antigravity",
    accountId: string,
    mode: "exclusive" | "add" | "remove" | "toggle" = "exclusive"
  ): Promise<{ ok: boolean; activeAccountIds: string[] }> {
    const response = await api.post<{ ok: boolean; activeAccountIds: string[] }>(
      "/oauth/accounts/activate",
      { provider, account_id: accountId, mode }
    );
    return response;
  },

  /**
   * Update OAuth account settings
   */
  async updateAccount(
    accountId: string,
    updates: {
      label?: string | null;
      modelOverride?: string | null;
      priority?: number;
      status?: "active" | "disabled";
    }
  ): Promise<void> {
    await api.patch(`/oauth/accounts/${accountId}`, {
      label: updates.label,
      model_override: updates.modelOverride,
      priority: updates.priority,
      status: updates.status,
    });
  },
};
