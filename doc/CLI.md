# CLI Reference

CoHalo CLI now supports both:

- instance setup/diagnostics (`onboard`, `doctor`, `configure`, `env`, `allowed-hostname`)
- control-plane client operations (issues, approvals, agents, activity, dashboard)

## Base Usage

Use repo script in development:

```sh
pnpm cohalo --help
```

First-time local bootstrap + run:

```sh
pnpm cohalo run
```

Choose local instance:

```sh
pnpm cohalo run --instance dev
```

## Deployment Modes

Mode taxonomy and design intent are documented in `doc/DEPLOYMENT-MODES.md`.

Current CLI behavior:

- `cohalo onboard` and `cohalo configure --section server` set deployment mode in config
- runtime can override mode with `COHALO_DEPLOYMENT_MODE`
- `cohalo run` and `cohalo doctor` do not yet expose a direct `--mode` flag

Target behavior (planned) is documented in `doc/DEPLOYMENT-MODES.md` section 5.

Allow an authenticated/private hostname (for example custom Tailscale DNS):

```sh
pnpm cohalo allowed-hostname dotta-macbook-pro
```

All client commands support:

- `--data-dir <path>`
- `--api-base <url>`
- `--api-key <token>`
- `--context <path>`
- `--profile <name>`
- `--json`

Company-scoped commands also support `--company-id <id>`.

Use `--data-dir` on any CLI command to isolate all default local state (config/context/db/logs/storage/secrets) away from `~/.cohalo`:

```sh
pnpm cohalo run --data-dir ./tmp/cohalo-dev
pnpm cohalo issue list --data-dir ./tmp/cohalo-dev
```

## Context Profiles

Store local defaults in `~/.cohalo/context.json`:

```sh
pnpm cohalo context set --api-base http://localhost:3100 --company-id <company-id>
pnpm cohalo context show
pnpm cohalo context list
pnpm cohalo context use default
```

To avoid storing secrets in context, set `apiKeyEnvVarName` and keep the key in env:

```sh
pnpm cohalo context set --api-key-env-var-name COHALO_API_KEY
export COHALO_API_KEY=...
```

## Company Commands

```sh
pnpm cohalo company list
pnpm cohalo company get <company-id>
pnpm cohalo company delete <company-id-or-prefix> --yes --confirm <same-id-or-prefix>
```

Examples:

```sh
pnpm cohalo company delete PAP --yes --confirm PAP
pnpm cohalo company delete 5cbe79ee-acb3-4597-896e-7662742593cd --yes --confirm 5cbe79ee-acb3-4597-896e-7662742593cd
```

Notes:

- Deletion is server-gated by `COHALO_ENABLE_COMPANY_DELETION`.
- With agent authentication, company deletion is company-scoped. Use the current company ID/prefix (for example via `--company-id` or `COHALO_COMPANY_ID`), not another company.

## Issue Commands

```sh
pnpm cohalo issue list --company-id <company-id> [--status todo,in_progress] [--assignee-agent-id <agent-id>] [--match text]
pnpm cohalo issue get <issue-id-or-identifier>
pnpm cohalo issue create --company-id <company-id> --title "..." [--description "..."] [--status todo] [--priority high]
pnpm cohalo issue update <issue-id> [--status in_progress] [--comment "..."]
pnpm cohalo issue comment <issue-id> --body "..." [--reopen]
pnpm cohalo issue checkout <issue-id> --agent-id <agent-id> [--expected-statuses todo,backlog,blocked]
pnpm cohalo issue release <issue-id>
```

## Agent Commands

```sh
pnpm cohalo agent list --company-id <company-id>
pnpm cohalo agent get <agent-id>
pnpm cohalo agent local-cli <agent-id-or-shortname> --company-id <company-id>
```

`agent local-cli` is the quickest way to run local Claude/Codex manually as a CoHalo agent:

- creates a new long-lived agent API key
- installs missing CoHalo skills into `~/.codex/skills` and `~/.claude/skills`
- prints `export ...` lines for `COHALO_API_URL`, `COHALO_COMPANY_ID`, `COHALO_AGENT_ID`, and `COHALO_API_KEY`

Example for shortname-based local setup:

```sh
pnpm cohalo agent local-cli codexcoder --company-id <company-id>
pnpm cohalo agent local-cli claudecoder --company-id <company-id>
```

## Approval Commands

```sh
pnpm cohalo approval list --company-id <company-id> [--status pending]
pnpm cohalo approval get <approval-id>
pnpm cohalo approval create --company-id <company-id> --type hire_agent --payload '{"name":"..."}' [--issue-ids <id1,id2>]
pnpm cohalo approval approve <approval-id> [--decision-note "..."]
pnpm cohalo approval reject <approval-id> [--decision-note "..."]
pnpm cohalo approval request-revision <approval-id> [--decision-note "..."]
pnpm cohalo approval resubmit <approval-id> [--payload '{"...":"..."}']
pnpm cohalo approval comment <approval-id> --body "..."
```

## Activity Commands

```sh
pnpm cohalo activity list --company-id <company-id> [--agent-id <agent-id>] [--entity-type issue] [--entity-id <id>]
```

## Dashboard Commands

```sh
pnpm cohalo dashboard get --company-id <company-id>
```

## Heartbeat Command

`heartbeat run` now also supports context/api-key options and uses the shared client stack:

```sh
pnpm cohalo heartbeat run --agent-id <agent-id> [--api-base http://localhost:3100] [--api-key <token>]
```

## Local Storage Defaults

Default local instance root is `~/.cohalo/instances/default`:

- config: `~/.cohalo/instances/default/config.json`
- embedded db: `~/.cohalo/instances/default/db`
- logs: `~/.cohalo/instances/default/logs`
- storage: `~/.cohalo/instances/default/data/storage`
- secrets key: `~/.cohalo/instances/default/secrets/master.key`

Override base home or instance with env vars:

```sh
COHALO_HOME=/custom/home COHALO_INSTANCE_ID=dev pnpm cohalo run
```

## Storage Configuration

Configure storage provider and settings:

```sh
pnpm cohalo configure --section storage
```

Supported providers:

- `local_disk` (default; local single-user installs)
- `s3` (S3-compatible object storage)
