import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { eq, and, desc, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import {
  oauthCredentials,
  oauthAccounts,
  oauthActiveAccounts,
  oauthStates,
  oauthDeviceCodes,
  type OAuthProvider,
  type DecryptedOAuthToken,
} from "@paperclipai/db";
import {
  BUILTIN_GITHUB_CLIENT_ID,
  BUILTIN_GOOGLE_CLIENT_ID,
  BUILTIN_GOOGLE_CLIENT_SECRET,
  OAUTH_BASE_URL,
  OAUTH_STATE_TTL_MS,
  OAUTH_ENCRYPTION_SECRET,
  encryptSecret,
  decryptSecret,
  sanitizeOAuthRedirect,
  appendOAuthQuery,
  pkceVerifier,
  b64url,
  normalizeOAuthProvider,
  oauthProviderPrefix,
} from "./helpers.js";

// ---------------------------------------------------------------------------
// OAuth Service - Database operations for OAuth
// ---------------------------------------------------------------------------

export class OAuthService {
  constructor(public db: Db) {}

  // ---------------------------------------------------------------------------
  // State Management
  // ---------------------------------------------------------------------------

  async consumeOAuthState(
    stateId: string,
    provider: string
  ): Promise<{ verifierEnc: string; redirectTo: string | null } | null> {
    const rows = await this.db
      .select()
      .from(oauthStates)
      .where(eq(oauthStates.id, stateId));

    const row = rows[0];
    if (!row) return null;

    // Delete the state (one-time use)
    await this.db.delete(oauthStates).where(eq(oauthStates.id, stateId));

    // Check expiration
    const createdAt = row.createdAt.getTime();
    if (Date.now() - createdAt > OAUTH_STATE_TTL_MS) return null;
    if (row.provider !== provider) return null;

    return { verifierEnc: row.verifierEnc ?? "", redirectTo: row.redirectTo };
  }

  async createOAuthState(
    provider: string,
    verifierEnc: string,
    redirectTo: string | null
  ): Promise<string> {
    const id = randomUUID();
    await this.db.insert(oauthStates).values({
      id,
      provider,
      verifierEnc,
      redirectTo,
    });
    return id;
  }

  // ---------------------------------------------------------------------------
  // Credential Management
  // ---------------------------------------------------------------------------

  async upsertOAuthCredential(input: {
    provider: string;
    source: string;
    email: string | null;
    scope: string | null;
    accessToken: string;
    refreshToken: string | null;
    expiresAt: Date | null;
    label?: string | null;
    modelOverride?: string | null;
    makeActive?: boolean;
    companyId?: string;
  }): Promise<string> {
    const normalizedProvider = normalizeOAuthProvider(input.provider as "github-copilot" | "antigravity");
    const now = new Date();
    const accessEnc = encryptSecret(input.accessToken);
    const refreshEnc = input.refreshToken ? encryptSecret(input.refreshToken) : null;
    const encData = encryptSecret(JSON.stringify({ access_token: input.accessToken }));

    // Upsert oauth_credentials (legacy table)
    await this.db
      .insert(oauthCredentials)
      .values({
        provider: normalizedProvider,
        source: input.source,
        encryptedData: encData,
        email: input.email,
        scope: input.scope,
        expiresAt: input.expiresAt,
        accessTokenEnc: accessEnc,
        refreshTokenEnc: refreshEnc,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: oauthCredentials.provider,
        set: {
          source: input.source,
          encryptedData: encData,
          email: input.email,
          scope: input.scope,
          expiresAt: input.expiresAt,
          updatedAt: now,
          accessTokenEnc: accessEnc,
          refreshTokenEnc: refreshEnc,
        },
      });

    // Find existing account by email
    let accountId: string | null = null;
    if (input.email) {
      const existing = await this.db
        .select({ id: oauthAccounts.id })
        .from(oauthAccounts)
        .where(
          and(
            eq(oauthAccounts.provider, normalizedProvider),
            eq(oauthAccounts.email, input.email)
          )
        )
        .orderBy(desc(oauthAccounts.updatedAt))
        .limit(1);
      if (existing[0]) accountId = existing[0].id;
    }

    if (!accountId) {
      // Get next priority
      const maxPriority = await this.db
        .select({ max: sql<number>`COALESCE(MAX(${oauthAccounts.priority}), 90) + 10` })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.provider, normalizedProvider));
      const nextPriority = maxPriority[0]?.max ?? 100;
      const defaultLabel = await this.getNextOAuthLabel(normalizedProvider);
      accountId = randomUUID();

      await this.db.insert(oauthAccounts).values({
        id: accountId,
        provider: normalizedProvider,
        companyId: input.companyId,
        source: input.source,
        label: input.label ?? defaultLabel,
        email: input.email,
        scope: input.scope,
        expiresAt: input.expiresAt,
        accessTokenEnc: accessEnc,
        refreshTokenEnc: refreshEnc,
        status: "active",
        priority: nextPriority,
        modelOverride: input.modelOverride ?? null,
        failureCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      // Update existing account
      let resolvedLabel: string | null = input.label ?? null;
      if (!resolvedLabel) {
        const current = await this.db
          .select({ label: oauthAccounts.label, email: oauthAccounts.email })
          .from(oauthAccounts)
          .where(eq(oauthAccounts.id, accountId));
        if (current[0] && (!current[0].label || (current[0].email && current[0].label === current[0].email))) {
          resolvedLabel = await this.getNextOAuthLabel(normalizedProvider);
        }
      }

      await this.db
        .update(oauthAccounts)
        .set({
          source: input.source,
          label: resolvedLabel ?? sql`${oauthAccounts.label}`,
          email: input.email,
          scope: input.scope,
          expiresAt: input.expiresAt,
          accessTokenEnc: accessEnc,
          refreshTokenEnc: refreshEnc,
          modelOverride: input.modelOverride ?? sql`${oauthAccounts.modelOverride}`,
          status: "active",
          updatedAt: now,
          lastSuccessAt: now,
          failureCount: 0,
          lastError: null,
          lastErrorAt: null,
        })
        .where(eq(oauthAccounts.id, accountId));
    }

    if (input.makeActive !== false && accountId) {
      await this.setActiveOAuthAccount(normalizedProvider, accountId);
    }

    await this.ensureOAuthActiveAccount(normalizedProvider);
    return accountId;
  }

  // ---------------------------------------------------------------------------
  // Account Management
  // ---------------------------------------------------------------------------

  async getNextOAuthLabel(provider: string): Promise<string> {
    const prefix = oauthProviderPrefix(provider);
    const count = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.provider, provider));
    const num = (count[0]?.count ?? 0) + 1;
    return `${prefix}-${num}`;
  }

  async getOAuthAccounts(provider: string, includeDisabled = false): Promise<DecryptedOAuthToken[]> {
    const conditions = [eq(oauthAccounts.provider, provider)];
    if (!includeDisabled) {
      conditions.push(eq(oauthAccounts.status, "active"));
    }

    const rows = await this.db
      .select()
      .from(oauthAccounts)
      .where(and(...conditions))
      .orderBy(oauthAccounts.priority);

    return rows.map((row) => this.decryptAccount(row));
  }

  async getPreferredOAuthAccounts(
    provider: string,
    opts: { includeDisabled?: boolean } = {}
  ): Promise<DecryptedOAuthToken[]> {
    // Get active account IDs
    const activeRows = await this.db
      .select({ accountId: oauthActiveAccounts.accountId })
      .from(oauthActiveAccounts)
      .where(eq(oauthActiveAccounts.provider, provider));

    const activeIds = new Set(activeRows.map((r) => r.accountId));

    const accounts = await this.getOAuthAccounts(provider, opts.includeDisabled);

    // Filter to active accounts first, then by priority
    const active = accounts.filter((a) => activeIds.has(a.id));
    const inactive = accounts.filter((a) => !activeIds.has(a.id));

    return [...active, ...inactive];
  }

  async getActiveOAuthAccountIds(provider: string): Promise<string[]> {
    const rows = await this.db
      .select({ accountId: oauthActiveAccounts.accountId })
      .from(oauthActiveAccounts)
      .where(eq(oauthActiveAccounts.provider, provider));
    return rows.map((r) => r.accountId);
  }

  async setActiveOAuthAccount(provider: string, accountId: string): Promise<void> {
    await this.db
      .insert(oauthActiveAccounts)
      .values({ provider, accountId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [oauthActiveAccounts.provider, oauthActiveAccounts.accountId],
        set: { updatedAt: new Date() },
      });
  }

  async setOAuthActiveAccounts(provider: string, accountIds: string[]): Promise<void> {
    // Remove all existing
    await this.db.delete(oauthActiveAccounts).where(eq(oauthActiveAccounts.provider, provider));
    // Insert new
    if (accountIds.length > 0) {
      await this.db.insert(oauthActiveAccounts).values(
        accountIds.map((accountId) => ({
          provider,
          accountId,
          updatedAt: new Date(),
        }))
      );
    }
  }

  async removeActiveOAuthAccount(provider: string, accountId: string): Promise<void> {
    await this.db
      .delete(oauthActiveAccounts)
      .where(
        and(
          eq(oauthActiveAccounts.provider, provider),
          eq(oauthActiveAccounts.accountId, accountId)
        )
      );
  }

  async ensureOAuthActiveAccount(provider: string): Promise<void> {
    const activeIds = await this.getActiveOAuthAccountIds(provider);
    if (activeIds.length > 0) return;

    // Find first active account
    const accounts = await this.db
      .select({ id: oauthAccounts.id })
      .from(oauthAccounts)
      .where(
        and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.status, "active"))
      )
      .orderBy(oauthAccounts.priority)
      .limit(1);

    if (accounts[0]) {
      await this.setActiveOAuthAccount(provider, accounts[0].id);
    }
  }

  async markOAuthAccountFailure(accountId: string, errorMessage: string): Promise<void> {
    await this.db
      .update(oauthAccounts)
      .set({
        failureCount: sql`${oauthAccounts.failureCount} + 1`,
        lastError: errorMessage,
        lastErrorAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(oauthAccounts.id, accountId));
  }

  async markOAuthAccountSuccess(accountId: string): Promise<void> {
    await this.db
      .update(oauthAccounts)
      .set({
        lastSuccessAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(oauthAccounts.id, accountId));
  }

  // ---------------------------------------------------------------------------
  // Disconnect
  // ---------------------------------------------------------------------------

  async disconnectOAuth(provider: string, accountId?: string): Promise<void> {
    const normalized = normalizeOAuthProvider(provider as "github-copilot" | "antigravity");

    if (accountId) {
      await this.db.delete(oauthAccounts).where(eq(oauthAccounts.id, accountId));
      await this.ensureOAuthActiveAccount(normalized);

      // Check if any accounts remain
      const remaining = await this.db
        .select({ count: sql<number>`COUNT(*)` })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.provider, normalized));

      if ((remaining[0]?.count ?? 0) === 0) {
        await this.db.delete(oauthCredentials).where(eq(oauthCredentials.provider, normalized));
        await this.db.delete(oauthActiveAccounts).where(eq(oauthActiveAccounts.provider, normalized));
      }
    } else {
      await this.db.delete(oauthAccounts).where(eq(oauthAccounts.provider, normalized));
      await this.db.delete(oauthActiveAccounts).where(eq(oauthActiveAccounts.provider, normalized));
      await this.db.delete(oauthCredentials).where(eq(oauthCredentials.provider, normalized));
    }
  }

  // ---------------------------------------------------------------------------
  // Account Update
  // ---------------------------------------------------------------------------

  async updateOAuthAccount(
    id: string,
    updates: {
      label?: string | null;
      modelOverride?: string | null;
      priority?: number;
      status?: "active" | "disabled";
    }
  ): Promise<boolean> {
    const existing = await this.db
      .select({ id: oauthAccounts.id, provider: oauthAccounts.provider })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.id, id));

    if (!existing[0]) return false;

    const setValues: Record<string, unknown> = { updatedAt: new Date() };
    if ("label" in updates) setValues.label = updates.label ?? null;
    if ("modelOverride" in updates) setValues.modelOverride = updates.modelOverride ?? null;
    if (typeof updates.priority === "number" && Number.isFinite(updates.priority)) {
      setValues.priority = Math.max(1, Math.round(updates.priority));
    }
    if (updates.status === "active" || updates.status === "disabled") {
      setValues.status = updates.status;
    }

    await this.db.update(oauthAccounts).set(setValues).where(eq(oauthAccounts.id, id));
    await this.ensureOAuthActiveAccount(existing[0].provider);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Decrypt helper
  // ---------------------------------------------------------------------------

  private decryptAccount(row: typeof oauthAccounts.$inferSelect): DecryptedOAuthToken {
    let accessToken = "";
    let refreshToken: string | null = null;

    try {
      if (row.accessTokenEnc) accessToken = decryptSecret(row.accessTokenEnc);
    } catch {
      // ignore
    }

    try {
      if (row.refreshTokenEnc) refreshToken = decryptSecret(row.refreshTokenEnc);
    } catch {
      // ignore
    }

    return {
      id: row.id,
      provider: row.provider as OAuthProvider,
      source: row.source,
      label: row.label,
      email: row.email,
      scope: row.scope,
      accessToken,
      refreshToken,
      expiresAt: row.expiresAt,
      status: row.status,
      priority: row.priority,
      modelOverride: row.modelOverride,
      failureCount: row.failureCount,
      lastError: row.lastError,
      lastErrorAt: row.lastErrorAt,
      lastSuccessAt: row.lastSuccessAt,
    };
  }
}

// ---------------------------------------------------------------------------
// OAuth Flow Helpers
// ---------------------------------------------------------------------------

export function startGitHubOAuth(
  redirectTo: string | undefined,
  callbackPath: string,
  db: Db
): string {
  const clientId = process.env.OAUTH_GITHUB_CLIENT_ID ?? BUILTIN_GITHUB_CLIENT_ID;
  if (!clientId) throw new Error("missing_OAUTH_GITHUB_CLIENT_ID");

  const stateId = randomUUID();
  const safeRedirect = sanitizeOAuthRedirect(redirectTo);

  // Create state synchronously
  db.insert(oauthStates)
    .values({
      id: stateId,
      provider: "github",
      verifierEnc: "none",
      redirectTo: safeRedirect,
    })
    .execute();

  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
  url.searchParams.set("state", stateId);
  url.searchParams.set("scope", "read:user user:email repo");
  return url.toString();
}

export async function startGoogleAntigravityOAuth(
  redirectTo: string | undefined,
  callbackPath: string,
  db: Db
): Promise<string> {
  const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("missing_OAUTH_GOOGLE_CLIENT_ID");

  const stateId = randomUUID();
  const verifier = pkceVerifier();
  const safeRedirect = sanitizeOAuthRedirect(redirectTo);
  const verifierEnc = encryptSecret(verifier);

  await db.insert(oauthStates).values({
    id: stateId,
    provider: "google_antigravity",
    verifierEnc,
    redirectTo: safeRedirect,
  });

  const challenge = b64url(createHash("sha256").update(verifier, "ascii").digest());

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
  url.searchParams.set(
    "scope",
    ["https://www.googleapis.com/auth/cloud-platform", "openid", "email", "profile"].join(" ")
  );
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", stateId);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  return url.toString();
}

export async function handleGitHubCallback(
  code: string,
  stateId: string,
  callbackPath: string,
  oauthService: OAuthService
): Promise<{ redirectTo: string }> {
  const stateRow = await oauthService.consumeOAuthState(stateId, "github");
  if (!stateRow) throw new Error("Invalid or expired state");

  const redirectTo = stateRow.redirectTo || "/";
  const clientId = process.env.OAUTH_GITHUB_CLIENT_ID ?? BUILTIN_GITHUB_CLIENT_ID;
  const clientSecret = process.env.OAUTH_GITHUB_CLIENT_SECRET;

  const tokenBody: Record<string, string> = {
    client_id: clientId,
    code,
    redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
  };
  if (clientSecret) tokenBody.client_secret = clientSecret;

  const tokenResp = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(tokenBody),
    signal: AbortSignal.timeout(10000),
  });
  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    error?: string;
    scope?: string;
  };
  if (!tokenData.access_token) throw new Error(tokenData.error || "No access token received");

  let email: string | null = null;
  try {
    const emailResp = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "paperclip",
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (emailResp.ok) {
      const emails = (await emailResp.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary = emails.find((e) => e.primary && e.verified);
      if (primary) email = primary.email;
    }
  } catch {
    // email fetch is best-effort
  }

  const grantedScope = tokenData.scope?.trim() || null;
  await oauthService.upsertOAuthCredential({
    provider: "github",
    source: "web-oauth",
    email,
    scope: grantedScope,
    accessToken: tokenData.access_token,
    refreshToken: null,
    expiresAt: null,
  });

  return {
    redirectTo: appendOAuthQuery(
      redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
      "oauth",
      "github-copilot"
    ),
  };
}

export async function handleGoogleAntigravityCallback(
  code: string,
  stateId: string,
  callbackPath: string,
  oauthService: OAuthService
): Promise<{ redirectTo: string }> {
  const stateRow = await oauthService.consumeOAuthState(stateId, "google_antigravity");
  if (!stateRow) throw new Error("Invalid or expired state");

  const redirectTo = stateRow.redirectTo || "/";
  const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? BUILTIN_GOOGLE_CLIENT_SECRET;
  const verifier = decryptSecret(stateRow.verifierEnc);

  const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    scope?: string;
  };
  if (!tokenData.access_token) throw new Error(tokenData.error || "No access token received");

  let email: string | null = null;
  try {
    const userResp = await fetch("https://www.googleapis.com/oauth2/v1/userinfo?alt=json", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (userResp.ok) {
      const ui = (await userResp.json()) as { email?: string };
      if (ui?.email) email = ui.email;
    }
  } catch {
    // userinfo best-effort
  }

  const expiresAt = tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000) : null;

  await oauthService.upsertOAuthCredential({
    provider: "google_antigravity",
    source: "web-oauth",
    email,
    scope: tokenData.scope || "openid email profile",
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || null,
    expiresAt,
  });

  return {
    redirectTo: appendOAuthQuery(
      redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
      "oauth",
      "antigravity"
    ),
  };
}

// ---------------------------------------------------------------------------
// Token Refresh
// ---------------------------------------------------------------------------

export async function refreshGoogleToken(
  credential: DecryptedOAuthToken,
  oauthService: OAuthService
): Promise<void> {
  if (!credential.refreshToken) {
    throw new Error("No refresh token available");
  }

  const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? BUILTIN_GOOGLE_CLIENT_SECRET;

  const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: credential.refreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(10000),
  });

  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };

  if (!tokenData.access_token) {
    throw new Error(tokenData.error || "Failed to refresh token");
  }

  const expiresAt = tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000) : null;
  const accessEnc = encryptSecret(tokenData.access_token);

  await oauthService.db
    .update(oauthAccounts)
    .set({
      accessTokenEnc: accessEnc,
      expiresAt,
      updatedAt: new Date(),
      lastSuccessAt: new Date(),
      failureCount: 0,
      lastError: null,
      lastErrorAt: null,
    })
    .where(eq(oauthAccounts.id, credential.id));
}

// ---------------------------------------------------------------------------
// Status Builder
// ---------------------------------------------------------------------------

export async function buildOAuthStatus(oauthService: OAuthService): Promise<{
  storageReady: boolean;
  providers: {
    "github-copilot": {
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
    };
    antigravity: {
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
    };
  };
}> {
  const storageReady = Boolean(OAUTH_ENCRYPTION_SECRET);

  const githubAccounts = await oauthService.getOAuthAccounts("github", true);
  const googleAccounts = await oauthService.getOAuthAccounts("google_antigravity", true);

  const buildProviderStatus = (accounts: DecryptedOAuthToken[], providerKey: "github-copilot" | "antigravity") => {
    const connected = accounts.length > 0;
    const hasAnyToken = accounts.some((a) => a.accessToken);
    const hasRefreshToken = accounts.some((a) => a.refreshToken);
    const firstAccount = accounts[0];

    return {
      connected,
      detected: false, // CLI detection not implemented yet
      executionReady: hasAnyToken && storageReady,
      requiresWebOAuth: !connected,
      source: firstAccount?.source ?? null,
      email: firstAccount?.email ?? null,
      scope: firstAccount?.scope ?? null,
      expiresAt: firstAccount?.expiresAt ?? null,
      webConnectable: true,
      hasRefreshToken,
      accounts,
    };
  };

  return {
    storageReady,
    providers: {
      "github-copilot": buildProviderStatus(githubAccounts, "github-copilot"),
      antigravity: buildProviderStatus(googleAccounts, "antigravity"),
    },
  };
}
