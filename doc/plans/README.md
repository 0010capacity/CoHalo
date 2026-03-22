# Plans

Architecture and migration planning documents for the Tauri desktop app.

## Documents

### [tauri-architecture-review.md](./tauri-architecture-review.md)
Technical review of the Tauri agent execution engine. Covers implementation bugs, missing features, and recommended fixes (session resumption, runtime state, parameter naming, etc.).

### [tauri-migration-architecture-improvements.md](./tauri-migration-architecture-improvements.md)
High-level migration plan from Node.js server to Tauri. 8 priorities over 6-10 weeks: agent execution engine, heartbeat/wakeup, real-time events, approvals, type sync, org chart, API gap closure, migrations.

### [upstream-audit-report.md](./upstream-audit-report.md)
Audit of what was lost/skipped during the fork from the original paperclip repo. Compares tables, services, routes, and adapters. Organized by phase (Phase 1: working保证, Phase 2: core features, etc.).

### [upstream-remediation-roadmap.md](./upstream-remediation-roadmap.md)
Detailed roadmap for restoring upstream features. 12 phases: infrastructure, core CRUD, heartbeat runtime, cost/budget, secrets, adapters, messenger, routines, file storage, workflows, frontend, middleware.

## Obsolete

- `tauri-remaining-issues-fix.md` - Merged into architecture-review and migration-architecture-improvements.
