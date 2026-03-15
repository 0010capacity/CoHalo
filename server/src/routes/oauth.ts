import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { Db } from "@paperclipai/db";
import { eq } from "drizzle-orm";
import { oauthStates, oauthAccounts } from "@paperclipai/db";
import {
  BUILTIN_GITHUB_CLIENT_ID,
  OAUTH_BASE_URL,
  OAUTH_ENCRYPTION_SECRET,
  OAUTH_STATE_TTL_MS,
  decryptSecret,
  encryptSecret,
  normalizeOAuthProvider,
} from "../oauth/helpers.js";
import {
  OAuthService,
  startGitHubOAuth,
  startGoogleAntigravityOAuth,
  handleGitHubCallback,
  handleGoogleAntigravityCallback,
  refreshGoogleToken,
  buildOAuthStatus,
} from "../oauth/providers.js";

export function oauthRoutes(db: Db) {
  const router = Router();
  const oauthService = new OAuthService(db);

  // ---------------------------------------------------------------------------
  // GET /api/oauth/status - Show connected accounts
  // ---------------------------------------------------------------------------
  router.get("/status", async (_req, res) => {
    try {
      const status = await buildOAuthStatus(oauthService);
      res.json(status);
    } catch (err) {
      console.error("[oauth] Failed to build OAuth status:", err);
      res.status(500).json({ error: "Failed to build OAuth status" });
    }
  });

  // ---------------------------------------------------------------------------
  // GET /api/oauth/start - Start OAuth flow
  // ---------------------------------------------------------------------------
  router.get("/start", async (req, res) => {
    const provider = req.query.provider as string | undefined;
    const redirectTo = req.query.redirect_to as string | undefined;

    try {
      let authorizeUrl: string;
      if (provider === "github-copilot") {
        authorizeUrl = startGitHubOAuth(redirectTo, "/api/oauth/callback/github-copilot", db);
      } else if (provider === "antigravity") {
        authorizeUrl = await startGoogleAntigravityOAuth(
          redirectTo,
          "/api/oauth/callback/antigravity",
          db
        );
      } else {
        return res.status(400).json({ error: `Unsupported provider: ${provider}` });
      }
      res.redirect(302, authorizeUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // GET /api/oauth/callback/github-copilot - GitHub OAuth callback
  // ---------------------------------------------------------------------------
  router.get("/callback/github-copilot", async (req, res) => {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const error = req.query.error as string | undefined;

    if (error || !code || !state) {
      const redirectUrl = new URL("/", OAUTH_BASE_URL);
      redirectUrl.searchParams.set("oauth_error", error || "missing_code");
      return res.redirect(redirectUrl.toString());
    }

    try {
      const result = await handleGitHubCallback(
        code,
        state,
        "/api/oauth/callback/github-copilot",
        oauthService
      );
      res.redirect(result.redirectTo);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[OAuth] GitHub/Copilot callback error:", msg);
      const redirectUrl = new URL("/", OAUTH_BASE_URL);
      redirectUrl.searchParams.set("oauth_error", msg);
      res.redirect(redirectUrl.toString());
    }
  });

  // ---------------------------------------------------------------------------
  // GET /api/oauth/callback/antigravity - Google Antigravity OAuth callback
  // ---------------------------------------------------------------------------
  router.get("/callback/antigravity", async (req, res) => {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const error = req.query.error as string | undefined;

    if (error || !code || !state) {
      const redirectUrl = new URL("/", OAUTH_BASE_URL);
      redirectUrl.searchParams.set("oauth_error", error || "missing_code");
      return res.redirect(redirectUrl.toString());
    }

    try {
      const result = await handleGoogleAntigravityCallback(
        code,
        state,
        "/api/oauth/callback/antigravity",
        oauthService
      );
      res.redirect(result.redirectTo);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[OAuth] Antigravity callback error:", msg);
      const redirectUrl = new URL("/", OAUTH_BASE_URL);
      redirectUrl.searchParams.set("oauth_error", msg);
      res.redirect(redirectUrl.toString());
    }
  });

  // ---------------------------------------------------------------------------
  // POST /api/oauth/github-copilot/device-start - Start device code flow
  // ---------------------------------------------------------------------------
  router.post("/github-copilot/device-start", async (_req, res) => {
    if (!OAUTH_ENCRYPTION_SECRET) {
      return res.status(400).json({ error: "missing_OAUTH_ENCRYPTION_SECRET" });
    }

    const clientId = process.env.OAUTH_GITHUB_CLIENT_ID || BUILTIN_GITHUB_CLIENT_ID;

    try {
      const resp = await fetch("https://github.com/login/device/code", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: clientId,
          scope: "read:user user:email repo",
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!resp.ok) {
        return res.status(502).json({ error: "github_device_code_failed", status: resp.status });
      }

      const json = (await resp.json()) as {
        device_code: string;
        user_code: string;
        verification_uri: string;
        expires_in: number;
        interval: number;
      };

      if (!json.device_code || !json.user_code) {
        return res.status(502).json({ error: "github_device_code_invalid" });
      }

      const stateId = randomUUID();
      await db.insert(oauthStates).values({
        id: stateId,
        provider: "github",
        verifierEnc: encryptSecret(json.device_code),
        redirectTo: null,
      });

      res.json({
        stateId,
        userCode: json.user_code,
        verificationUri: json.verification_uri,
        expiresIn: json.expires_in,
        interval: json.interval,
      });
    } catch (err) {
      res.status(500).json({ error: "github_device_start_failed", message: String(err) });
    }
  });

  // ---------------------------------------------------------------------------
  // POST /api/oauth/github-copilot/device-poll - Poll device code flow
  // ---------------------------------------------------------------------------
  router.post("/github-copilot/device-poll", async (req, res) => {
    const stateId = (req.body as { stateId?: string })?.stateId;
    if (!stateId || typeof stateId !== "string") {
      return res.status(400).json({ error: "stateId is required" });
    }

    const rows = await db
      .select()
      .from(oauthStates)
      .where(eq(oauthStates.id, stateId));

    const row = rows[0];
    if (!row || row.provider !== "github") {
      return res.status(400).json({ error: "invalid_state", status: "expired" });
    }

    const createdAt = row.createdAt.getTime();
    if (Date.now() - createdAt > OAUTH_STATE_TTL_MS) {
      await db.delete(oauthStates).where(eq(oauthStates.id, stateId));
      return res.json({ status: "expired" });
    }

    let deviceCode: string;
    try {
      deviceCode = decryptSecret(row.verifierEnc ?? "");
    } catch {
      return res.status(500).json({ error: "decrypt_failed" });
    }

    const clientId = process.env.OAUTH_GITHUB_CLIENT_ID || BUILTIN_GITHUB_CLIENT_ID;

    try {
      const resp = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: clientId,
          device_code: deviceCode,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!resp.ok) {
        return res.status(502).json({ error: "github_poll_failed", status: "error" });
      }

      const json = (await resp.json()) as Record<string, unknown>;

      if ("access_token" in json && typeof json.access_token === "string") {
        await db.delete(oauthStates).where(eq(oauthStates.id, stateId));
        const accessToken = json.access_token;

        let email: string | null = null;
        try {
          const emailsResp = await fetch("https://api.github.com/user/emails", {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "User-Agent": "paperclip",
              Accept: "application/vnd.github+json",
            },
            signal: AbortSignal.timeout(5000),
          });
          if (emailsResp.ok) {
            const emails = (await emailsResp.json()) as Array<{
              email: string;
              primary: boolean;
              verified: boolean;
            }>;
            const primary = emails.find((e) => e.primary && e.verified);
            if (primary) email = primary.email;
          }
        } catch {
          // best-effort
        }

        const grantedScope = typeof json.scope === "string" && json.scope.trim() ? json.scope : null;
        await oauthService.upsertOAuthCredential({
          provider: "github",
          source: "web-oauth",
          email,
          scope: grantedScope,
          accessToken,
          refreshToken: null,
          expiresAt: null,
        });

        return res.json({ status: "complete", email });
      }

      const error = typeof json.error === "string" ? json.error : "unknown";
      if (error === "authorization_pending") return res.json({ status: "pending" });
      if (error === "slow_down") return res.json({ status: "slow_down" });
      if (error === "expired_token") {
        await db.delete(oauthStates).where(eq(oauthStates.id, stateId));
        return res.json({ status: "expired" });
      }
      if (error === "access_denied") {
        await db.delete(oauthStates).where(eq(oauthStates.id, stateId));
        return res.json({ status: "denied" });
      }
      return res.json({ status: "error", error });
    } catch (err) {
      return res.status(500).json({ error: "github_poll_error", message: String(err) });
    }
  });

  // ---------------------------------------------------------------------------
  // POST /api/oauth/disconnect - Disconnect OAuth account
  // ---------------------------------------------------------------------------
  router.post("/disconnect", async (req, res) => {
    const body = (req.body as { provider?: string; account_id?: string }) ?? {};
    const provider = normalizeOAuthProvider(body.provider as "github-copilot" | "antigravity");

    if (!provider) {
      return res.status(400).json({ error: `Invalid provider: ${body.provider}` });
    }

    await oauthService.disconnectOAuth(provider, body.account_id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // POST /api/oauth/refresh - Refresh OAuth token (Antigravity only)
  // ---------------------------------------------------------------------------
  router.post("/refresh", async (req, res) => {
    const body = (req.body as { provider?: string; account_id?: string }) ?? {};
    const provider = normalizeOAuthProvider(body.provider as "github-copilot" | "antigravity");

    if (provider !== "google_antigravity") {
      return res.status(400).json({ error: `Unsupported provider for refresh: ${provider}` });
    }

    let cred;
    if (body.account_id) {
      const accounts = await oauthService.getOAuthAccounts(provider, true);
      cred = accounts.find((a) => a.id === body.account_id) ?? null;
    } else {
      const accounts = await oauthService.getPreferredOAuthAccounts(provider);
      cred = accounts[0] ?? null;
    }

    if (!cred) {
      return res.status(404).json({ error: "No credential found for google_antigravity" });
    }

    if (!cred.refreshToken) {
      return res
        .status(400)
        .json({ error: "No refresh token available — re-authentication required" });
    }

    try {
      await refreshGoogleToken(cred, oauthService);
      console.log("[oauth] Manual refresh: Antigravity token renewed");

      const updated = await db
        .select({ expiresAt: oauthAccounts.expiresAt, updatedAt: oauthAccounts.updatedAt })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.id, cred.id));

      res.json({
        ok: true,
        expires_at: updated[0]?.expiresAt ?? null,
        refreshed_at: Date.now(),
        account_id: cred.id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[oauth] Manual refresh failed for Antigravity:", msg);
      res.status(500).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // POST /api/oauth/accounts/activate - Activate/deactivate accounts
  // ---------------------------------------------------------------------------
  router.post("/accounts/activate", async (req, res) => {
    const body = (req.body as {
      provider?: string;
      account_id?: string;
      mode?: "exclusive" | "add" | "remove" | "toggle";
    }) ?? {};

    const provider = normalizeOAuthProvider(body.provider as "github-copilot" | "antigravity");
    const mode = body.mode ?? "exclusive";

    if (!provider || !body.account_id) {
      return res.status(400).json({ error: "provider and account_id are required" });
    }

    const accounts = await db
      .select({ id: oauthAccounts.id, status: oauthAccounts.status })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.id, body.account_id));

    const account = accounts[0];
    if (!account) {
      return res.status(404).json({ error: "account_not_found" });
    }

    if ((mode === "exclusive" || mode === "add" || mode === "toggle") && account.status !== "active") {
      return res.status(400).json({ error: "account_disabled" });
    }

    if (mode === "exclusive") {
      await oauthService.setOAuthActiveAccounts(provider, [body.account_id]);
    } else if (mode === "add") {
      await oauthService.setActiveOAuthAccount(provider, body.account_id);
    } else if (mode === "remove") {
      await oauthService.removeActiveOAuthAccount(provider, body.account_id);
    } else if (mode === "toggle") {
      const activeIds = new Set(await oauthService.getActiveOAuthAccountIds(provider));
      if (activeIds.has(body.account_id)) {
        await oauthService.removeActiveOAuthAccount(provider, body.account_id);
      } else {
        await oauthService.setActiveOAuthAccount(provider, body.account_id);
      }
    } else {
      return res.status(400).json({ error: "invalid_mode" });
    }

    const activeIdsAfter = await oauthService.getActiveOAuthAccountIds(provider);
    if (activeIdsAfter.length === 0 && (mode === "remove" || mode === "toggle")) {
      // Find fallback
      const fallbacks = await db
        .select({ id: oauthAccounts.id })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.provider, provider))
        .orderBy(oauthAccounts.priority)
        .limit(1);

      if (fallbacks[0] && fallbacks[0].id !== body.account_id) {
        await oauthService.setActiveOAuthAccount(provider, fallbacks[0].id);
      } else {
        await oauthService.ensureOAuthActiveAccount(provider);
      }
    } else {
      await oauthService.ensureOAuthActiveAccount(provider);
    }

    res.json({ ok: true, activeAccountIds: await oauthService.getActiveOAuthAccountIds(provider) });
  });

  // ---------------------------------------------------------------------------
  // PUT /api/oauth/accounts/:id - Update account settings
  // ---------------------------------------------------------------------------
  router.put("/accounts/:id", async (req, res) => {
    const id = req.params.id;
    const body = (req.body as {
      label?: string | null;
      model_override?: string | null;
      priority?: number;
      status?: "active" | "disabled";
    }) ?? {};

    const success = await oauthService.updateOAuthAccount(id, body);
    if (!success) {
      return res.status(404).json({ error: "account_not_found" });
    }

    res.json({ ok: true });
  });

  return router;
}
