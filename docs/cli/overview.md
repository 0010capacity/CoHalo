---
title: CLI Overview
summary: CLI installation and setup
---

The CoHalo CLI handles instance setup, diagnostics, and control-plane operations.

## Usage

```sh
pnpm cohalo --help
```

## Global Options

All commands support:

| Flag | Description |
|------|-------------|
| `--data-dir <path>` | Local CoHalo data root (isolates from `~/.cohalo`) |
| `--api-base <url>` | API base URL |
| `--api-key <token>` | API authentication token |
| `--context <path>` | Context file path |
| `--profile <name>` | Context profile name |
| `--json` | Output as JSON |

Company-scoped commands also accept `--company-id <id>`.

For clean local instances, pass `--data-dir` on the command you run:

```sh
pnpm cohalo run --data-dir ./tmp/cohalo-dev
```

## Context Profiles

Store defaults to avoid repeating flags:

```sh
# Set defaults
pnpm cohalo context set --api-base http://localhost:3100 --company-id <id>

# View current context
pnpm cohalo context show

# List profiles
pnpm cohalo context list

# Switch profile
pnpm cohalo context use default
```

To avoid storing secrets in context, use an env var:

```sh
pnpm cohalo context set --api-key-env-var-name COHALO_API_KEY
export COHALO_API_KEY=...
```

Context is stored at `~/.cohalo/context.json`.

## Command Categories

The CLI has two categories:

1. **[Setup commands](/cli/setup-commands)** — instance bootstrap, diagnostics, configuration
2. **[Control-plane commands](/cli/control-plane-commands)** — issues, agents, approvals, activity
