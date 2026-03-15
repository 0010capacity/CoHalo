import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { companies } from "./companies.js";

/**
 * OAuth provider types
 */
export const OAUTH_PROVIDERS = ["github", "google_antigravity"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/**
 * OAuth credentials table - stores encrypted OAuth tokens
 * This is the legacy single-credential store, kept for migration compatibility
 */
export const oauthCredentials = pgTable(
  "oauth_credentials",
  {
    provider: text("provider").primaryKey(), // 'github' | 'google_antigravity'
    source: text("source"), // 'web-oauth' | 'file-detected' | 'legacy'
    encryptedData: text("encrypted_data"),
    email: text("email"),
    scope: text("scope"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    accessTokenEnc: text("access_token_enc"),
    refreshTokenEnc: text("refresh_token_enc"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  }
);

/**
 * OAuth accounts table - multi-account pool with priority and status
 * Supports multiple accounts per provider per company
 */
export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(), // 'github' | 'google_antigravity'
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    source: text("source"), // 'web-oauth' | 'file-detected'
    label: text("label"), // User-friendly name like "Copi-1", "Anti-1"
    email: text("email"),
    scope: text("scope"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    accessTokenEnc: text("access_token_enc"),
    refreshTokenEnc: text("refresh_token_enc"),
    status: text("status").notNull().default("active"), // 'active' | 'disabled'
    priority: integer("priority").notNull().default(100), // Lower = higher priority
    modelOverride: text("model_override"), // Per-account model override
    failureCount: integer("failure_count").notNull().default(0),
    lastError: text("last_error"),
    lastErrorAt: timestamp("last_error_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    providerIdx: index("oauth_accounts_provider_idx").on(table.provider),
    companyIdx: index("oauth_accounts_company_idx").on(table.companyId),
    statusIdx: index("oauth_accounts_status_idx").on(table.status),
  })
);

/**
 * OAuth active accounts - tracks which accounts are currently active per provider
 * Composite primary key: (provider, account_id)
 */
export const oauthActiveAccounts = pgTable(
  "oauth_active_accounts",
  {
    provider: text("provider").notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => oauthAccounts.id, { onDelete: "cascade" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.provider, table.accountId] }),
  })
);

/**
 * OAuth states table - temporary storage for OAuth flow state
 * Used during web OAuth flow to store PKCE verifier and redirect info
 */
export const oauthStates = pgTable(
  "oauth_states",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    verifierEnc: text("verifier_enc"), // Encrypted PKCE verifier (for Google)
    redirectTo: text("redirect_to"), // Where to redirect after OAuth
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("oauth_states_created_at_idx").on(table.createdAt),
  })
);

/**
 * OAuth device codes - for GitHub device code flow
 */
export const oauthDeviceCodes = pgTable(
  "oauth_device_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull().default("github"),
    deviceCode: text("device_code").notNull(),
    userCode: text("user_code").notNull(),
    verificationUri: text("verification_uri").notNull(),
    expiresIn: integer("expires_in").notNull(), // Seconds
    interval: integer("interval").notNull().default(5), // Polling interval in seconds
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    completed: boolean("completed").notNull().default(false),
    accessTokenEnc: text("access_token_enc"), // Filled when completed
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => ({
    deviceCodeIdx: index("oauth_device_codes_device_code_idx").on(table.deviceCode),
    userCodeIdx: index("oauth_device_codes_user_code_idx").on(table.userCode),
    expiresAtIdx: index("oauth_device_codes_expires_at_idx").on(table.expiresAt),
  })
);

/**
 * Decrypted OAuth token structure (runtime use, not stored)
 */
export interface DecryptedOAuthToken {
  id: string;
  provider: OAuthProvider;
  source: string | null;
  label: string | null;
  email: string | null;
  scope: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  status: string;
  priority: number;
  modelOverride: string | null;
  failureCount: number;
  lastError: string | null;
  lastErrorAt: Date | null;
  lastSuccessAt: Date | null;
}

/**
 * OAuth status for a provider
 */
export interface OAuthProviderStatus {
  connected: boolean;
  detected: boolean; // Detected from CLI files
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

/**
 * OAuth status response
 */
export interface OAuthStatus {
  "github-copilot": OAuthProviderStatus;
  antigravity: OAuthProviderStatus;
}
