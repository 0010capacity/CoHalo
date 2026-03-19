---
title: Setup Commands
summary: Onboard, run, doctor, and configure
---

Instance setup and diagnostics commands.

## `cohalo run`

One-command bootstrap and start:

```sh
pnpm cohalo run
```

Does:

1. Auto-onboards if config is missing
2. Runs `cohalo doctor` with repair enabled
3. Starts the server when checks pass

Choose a specific instance:

```sh
pnpm cohalo run --instance dev
```

## `cohalo onboard`

Interactive first-time setup:

```sh
pnpm cohalo onboard
```

First prompt:

1. `Quickstart` (recommended): local defaults (embedded database, no LLM provider, local disk storage, default secrets)
2. `Advanced setup`: full interactive configuration

Start immediately after onboarding:

```sh
pnpm cohalo onboard --run
```

Non-interactive defaults + immediate start (opens browser on server listen):

```sh
pnpm cohalo onboard --yes
```

## `cohalo doctor`

Health checks with optional auto-repair:

```sh
pnpm cohalo doctor
pnpm cohalo doctor --repair
```

Validates:

- Server configuration
- Database connectivity
- Secrets adapter configuration
- Storage configuration
- Missing key files

## `cohalo configure`

Update configuration sections:

```sh
pnpm cohalo configure --section server
pnpm cohalo configure --section secrets
pnpm cohalo configure --section storage
```

## `cohalo env`

Show resolved environment configuration:

```sh
pnpm cohalo env
```

## `cohalo allowed-hostname`

Allow a private hostname for authenticated/private mode:

```sh
pnpm cohalo allowed-hostname my-tailscale-host
```

## Local Storage Paths

| Data | Default Path |
|------|-------------|
| Config | `~/.cohalo/instances/default/config.json` |
| Database | `~/.cohalo/instances/default/db` |
| Logs | `~/.cohalo/instances/default/logs` |
| Storage | `~/.cohalo/instances/default/data/storage` |
| Secrets key | `~/.cohalo/instances/default/secrets/master.key` |

Override with:

```sh
COHALO_HOME=/custom/home COHALO_INSTANCE_ID=dev pnpm cohalo run
```

Or pass `--data-dir` directly on any command:

```sh
pnpm cohalo run --data-dir ./tmp/cohalo-dev
pnpm cohalo doctor --data-dir ./tmp/cohalo-dev
```
