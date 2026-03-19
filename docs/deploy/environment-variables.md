---
title: Environment Variables
summary: Full environment variable reference
---

All environment variables that CoHalo uses for server configuration.

## Server Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3100` | Server port |
| `HOST` | `127.0.0.1` | Server host binding |
| `DATABASE_URL` | (embedded) | PostgreSQL connection string |
| `COHALO_HOME` | `~/.cohalo` | Base directory for all CoHalo data |
| `COHALO_INSTANCE_ID` | `default` | Instance identifier (for multiple local instances) |
| `COHALO_DEPLOYMENT_MODE` | `local_trusted` | Runtime mode override |

## Secrets

| Variable | Default | Description |
|----------|---------|-------------|
| `COHALO_SECRETS_MASTER_KEY` | (from file) | 32-byte encryption key (base64/hex/raw) |
| `COHALO_SECRETS_MASTER_KEY_FILE` | `~/.cohalo/.../secrets/master.key` | Path to key file |
| `COHALO_SECRETS_STRICT_MODE` | `false` | Require secret refs for sensitive env vars |

## Agent Runtime (Injected into agent processes)

These are set automatically by the server when invoking agents:

| Variable | Description |
|----------|-------------|
| `COHALO_AGENT_ID` | Agent's unique ID |
| `COHALO_COMPANY_ID` | Company ID |
| `COHALO_API_URL` | CoHalo API base URL |
| `COHALO_API_KEY` | Short-lived JWT for API auth |
| `COHALO_RUN_ID` | Current heartbeat run ID |
| `COHALO_TASK_ID` | Issue that triggered this wake |
| `COHALO_WAKE_REASON` | Wake trigger reason |
| `COHALO_WAKE_COMMENT_ID` | Comment that triggered this wake |
| `COHALO_APPROVAL_ID` | Resolved approval ID |
| `COHALO_APPROVAL_STATUS` | Approval decision |
| `COHALO_LINKED_ISSUE_IDS` | Comma-separated linked issue IDs |

## LLM Provider Keys (for adapters)

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Anthropic API key (for Claude Local adapter) |
| `OPENAI_API_KEY` | OpenAI API key (for Codex Local adapter) |
