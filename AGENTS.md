# AGENTS.md

Guidance for human and AI contributors working in this repository.

## 1. Purpose

Cohalo is a Tauri desktop application for orchestrating AI-agent companies.
The app uses a local SQLite database and provides a React-based UI for managing agents, projects, goals, and tasks.

## 2. Project Structure

- `src/`: React + Vite frontend
  - `api/`: API clients that use Tauri invoke or HTTP fetch
  - `components/`: UI components
  - `context/`: React context providers
  - `pages/`: Page components
  - `lib/`: Utilities, types, validators, constants
- `src-tauri/`: Tauri/Rust backend
  - `src/commands/`: Tauri command handlers (API endpoints)
  - `src/db/`: SQLite schema and database operations
  - `src/models/`: Rust data models
- `public/`: Static assets

## 3. Dev Setup

```bash
npm install
npm run tauri:dev
```

This starts:
- Frontend: `http://localhost:5173` (Vite dev server)
- Tauri window with hot reload

Prerequisites:
- Node.js 20+
- Rust 1.77.2+
- Platform-specific build tools (see Tauri docs)

## 4. Architecture

### Frontend-Backend Communication

The app uses a dual-mode API client:
- **Tauri mode**: Uses `invoke()` to call Rust commands directly
- **Web mode**: Falls back to HTTP fetch (for development/testing)

All API calls go through `src/api/client.ts` which detects the environment and routes accordingly.

### Database

SQLite database is stored in the app's data directory:
- macOS: `~/Library/Application Support/com.cohalo.desktop/`
- Windows: `%APPDATA%\com.cohalo.desktop\`
- Linux: `~/.local/share/com.cohalo.desktop/`

Schema is defined in `src-tauri/src/db/schema.rs` with migrations run on startup.

## 5. Core Engineering Rules

1. **Keep changes company-scoped.**
   Every domain entity should be scoped to a company and company boundaries must be enforced.

2. **Keep contracts synchronized.**
   If you change data models, update all impacted layers:
   - `src-tauri/src/db/schema.rs` (Rust schema)
   - `src-tauri/src/models/` (Rust models)
   - `src-tauri/src/commands/` (Rust commands)
   - `src/lib/shared/types/` (TypeScript types)
   - `src/api/` (API clients)

3. **Use the shared type system.**
   TypeScript types in `src/lib/shared/` should match Rust models in `src-tauri/src/models/`.

## 6. Database Change Workflow

When changing data model:

1. Edit `src-tauri/src/db/schema.rs`
2. Add migration function and call it in `run_migrations()`
3. Update `src-tauri/src/models/` with corresponding Rust structs
4. Update `src/lib/shared/types/` with corresponding TypeScript types
5. Update `src-tauri/src/commands/` to expose new operations
6. Update `src/api/` to call new Tauri commands

## 7. Verification Before Hand-off

Run this full check before claiming done:

```bash
npm run typecheck
npm run build
npm run tauri:build
```

## 8. UI Expectations

- Keep routes and nav aligned with available API surface
- Use company selection context for company-scoped pages
- Surface failures clearly; do not silently ignore API errors
- Follow the design system in `src/components/ui/`

## 9. Definition of Done

A change is done when all are true:

1. TypeScript typecheck passes
2. Frontend build passes
3. Tauri build passes
4. Types are synced across Rust and TypeScript
5. UI reflects the changes correctly
