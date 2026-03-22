# Tauri Migration Architecture Improvements Plan

## Current State Summary

The migration from server (Node.js Express) to Tauri desktop app is approximately **25% complete**.

- ✅ Database schema defined (SQLite via Rusqlite)
- ✅ Basic CRUD commands for companies, agents, issues, goals, meetings, chat, documents, skills
- ✅ UI components and React Query-based API layer
- ❌ Agent execution engine (TypeScript/Node.js only, cannot run in Tauri)
- ❌ Heartbeat/wakeup runtime loop
- ❌ Real-time event system (WebSocket server missing)
- ❌ 75% of frontend API calls have no Tauri backend
- ❌ Approval workflow non-functional
- ❌ Activity logging non-functional

---

## Priority 1: Agent Execution Engine (Critical)

**Problem**: Agents cannot actually run. The adapter execute code is TypeScript that spawns Node.js child processes.

**Solution**: Implement process spawning in Rust using `tauri-plugin-shell` (already included but unused).

### Implementation Steps

1. **Create Rust adapter execution module**
   ```
   src-tauri/src/adapter/
   ├── mod.rs
   ├── types.rs          # AdapterConfig, ExecuteResult, StreamEvent
   ├── claude_local.rs   # Claude CLI execution
   ├── codex_local.rs    # Codex execution
   ├── opencode_local.rs # OpenCode execution
   ├── cursor.rs         # Cursor agent execution
   └── process.rs        # Generic process adapter
   ```

2. **Define adapter config types in Rust**
   - Mirror TypeScript `AdapterConfig` structure
   - Parse JSON from `agents.adapter_config` column
   - Validate required fields

3. **Implement process execution**
   - Use `tauri_plugin_shell::ShellExt` or `std::process::Command`
   - Stream stdout/stderr as Tauri events
   - Handle timeouts and graceful shutdown
   - Parse adapter-specific output formats

4. **Add Tauri commands**
   ```rust
   #[tauri::command]
   async fn execute_agent_run(
       db: State<'_, Database>,
       app: tauri::AppHandle,
       agent_id: String,
       issue_id: Option<String>,
       input: Option<String>,
   ) -> Result<HeartbeatRun>;
   ```

5. **Instructions file loading**
   - Read `instructionsFilePath` from adapter_config
   - Inject into process via `--append-system-prompt-file` or equivalent

---

## Priority 2: Heartbeat/Wakeup Engine

**Problem**: The heartbeat run queue and agent wakeup mechanism exists in types but has no implementation.

### Implementation Steps

1. **Add Tauri commands for heartbeat runs**
   ```rust
   #[tauri::command]
   async fn list_heartbeat_runs(company_id: String, agent_id: Option<String>) -> Result<Vec<HeartbeatRun>>;

   #[tauri::command]
   async fn get_heartbeat_run(run_id: String) -> Result<HeartbeatRun>;

   #[tauri::command]
   async fn cancel_heartbeat_run(run_id: String) -> Result<()>;

   #[tauri::command]
   async fn get_heartbeat_run_events(run_id: String) -> Result<Vec<HeartbeatRunEvent>>;
   ```

2. **Add wakeup queue commands**
   ```rust
   #[tauri::command]
   async fn queue_agent_wakeup(
       agent_id: String,
       trigger: WakeupTrigger,
       issue_id: Option<String>,
   ) -> Result<WakeupRequest>;

   #[tauri::command]
   async fn list_pending_wakeups(company_id: String) -> Result<Vec<WakeupRequest>>;
   ```

3. **Implement runtime state management**
   - Track `AgentRuntimeState` per agent
   - Persist sessionId, token usage, costs after each run
   - Handle session resumption for Claude CLI

4. **Task session tracking**
   - Create/update `AgentTaskSession` when agent works on an issue
   - Scope sessions by workspace path

---

## Priority 3: Real-time Event System

**Problem**: `LiveUpdatesProvider` connects to WebSocket that doesn't exist. Tauri has no event emission.

**Solution**: Use Tauri's built-in event system (`app.emit()`) to push events to frontend.

### Implementation Steps

1. **Define event types in Rust**
   ```rust
   #[derive(Clone, Serialize)]
   #[serde(tag = "type")]
   enum LiveEvent {
       HeartbeatRunStarted { agent_id: String, run_id: String },
       HeartbeatRunCompleted { agent_id: String, run_id: String, status: String },
       AgentStatusChanged { agent_id: String, status: String },
       ActivityLogged { company_id: String, activity: ActivityLogEntry },
       ChatMessage { company_id: String, message: ChatMessage },
       IssueUpdated { company_id: String, issue_id: String },
       ApprovalCreated { company_id: String, approval_id: String },
       // ... match existing 13 event types
   }
   ```

2. **Emit events from Tauri commands**
   ```rust
   app.emit("live-event", &event)?;
   ```

3. **Update frontend LiveUpdatesProvider**
   - Remove WebSocket connection logic
   - Use `listen('live-event', ...)` from `@tauri-apps/api/event`
   - Keep same cache invalidation logic

4. **Activity logging**
   - Add `log_activity` Tauri command
   - Auto-log from agent execution, issue updates, etc.
   - Wire up to existing `activity_log` table

---

## Priority 4: Approval System

**Problem**: `approvals` table exists but no commands. Agents cannot request or receive approvals.

### Implementation Steps

1. **Add approval commands**
   ```rust
   #[tauri::command]
   async fn list_approvals(company_id: String, status: Option<String>) -> Result<Vec<Approval>>;

   #[tauri::command]
   async fn create_approval(approval: CreateApproval) -> Result<Approval>;

   #[tauri::command]
   async fn approve_approval(approval_id: String, comment: Option<String>) -> Result<Approval>;

   #[tauri::command]
   async fn reject_approval(approval_id: String, comment: Option<String>) -> Result<Approval>;

   #[tauri::command]
   async fn request_revision(approval_id: String, feedback: String) -> Result<Approval>;
   ```

2. **Wire approval into hire flow**
   - When `hire` is called, check if approval needed
   - Create approval record with `hire_agent` type
   - Return pending approval status

3. **Add approval comments**
   - `list_approval_comments(approval_id)`
   - `create_approval_comment(approval_id, content)`

---

## Priority 5: Type Synchronization

**Problem**: Rust and TypeScript models are out of sync.

### Implementation Steps

1. **Unify CompanyDocument model**
   - Option A: Update Rust to match TS (add path, content, tags, isDeleted, createdBy)
   - Option B: Update TS to match Rust (simpler, remove unused fields)
   - Recommendation: Option A - TS model is richer and used by UI

2. **Unify Skill model**
   - Add `install` field to Rust Skill struct
   - Add `AgentSkill` CRUD commands

3. **Add Rust-side validation**
   - Use `serde` with `#[serde(deny_unknown_fields)]`
   - Add validation for adapter_config JSON structure
   - Return clear error messages

4. **Generate types from single source**
   - Consider using `ts-rs` crate to generate TypeScript from Rust types
   - Or use `json-schema` + codegen

---

## Priority 6: Org Chart & Hiring

**Problem**: `reports_to` field exists but no tree queries. `applyTemplate` has no Tauri equivalent.

### Implementation Steps

1. **Add org chart command**
   ```rust
   #[tauri::command]
   async fn get_org_chart(company_id: String) -> Result<OrgChart>;
   ```

2. **Recursive CTE for tree**
   ```sql
   WITH RECURSIVE org_tree AS (
       SELECT id, name, role, reports_to, 0 as depth
       FROM agents WHERE company_id = ? AND reports_to IS NULL
       UNION ALL
       SELECT a.id, a.name, a.role, a.reports_to, t.depth + 1
       FROM agents a
       JOIN org_tree t ON a.reports_to = t.id
   )
   SELECT * FROM org_tree ORDER BY depth;
   ```

3. **Add apply_template command**
   - Take org template key
   - Create multiple agents in transaction
   - Set up `reports_to` relationships

4. **Add agent config revisions**
   - `list_config_revisions(agent_id)`
   - `rollback_config_revision(agent_id, revision_id)`

---

## Priority 7: Remaining API Gap Closure

Systematically implement missing Tauri commands:

### Agent Management
- `update_agent_status` (pause/resume/terminate)
- `list_agent_api_keys`, `create_agent_api_key`, `revoke_agent_api_key`
- `get_agent_runtime_state`, `update_agent_runtime_state`
- `list_agent_task_sessions`

### Issues
- `checkout_issue` (claim for execution)
- `list_issue_comments`, `create_issue_comment`
- `list_issue_activity`

### Documents
- `update_document`, `delete_document`
- `list_document_versions`

### Dashboard & Costs
- `get_dashboard_summary`
- `list_cost_events`

### Sidebar & Badges
- `get_sidebar_badges`

---

## Priority 8: Database Migration System

**Problem**: Schema uses `CREATE TABLE IF NOT EXISTS` with no versioning.

### Implementation Steps

1. **Add migration tracking table**
   ```sql
   CREATE TABLE IF NOT EXISTS schema_migrations (
       version INTEGER PRIMARY KEY,
       applied_at TEXT NOT NULL
   );
   ```

2. **Create migration runner**
   - Check current version
   - Apply pending migrations in order
   - Record applied versions

3. **Convert existing schema to migration 0001**
   - Keep as baseline
   - Future changes become incremental migrations

---

## Architecture Decision Records

### ADR-001: Process Execution Strategy
- **Decision**: Use `tauri-plugin-shell` for process spawning
- **Rationale**: Already included, handles cross-platform differences, supports async
- **Alternatives**: Direct `std::process::Command` (more control, more complexity)

### ADR-002: Event Delivery
- **Decision**: Use Tauri's `app.emit()` for real-time events
- **Rationale**: Built-in, no WebSocket server needed, works with frontend `listen()`
- **Alternatives**: SSE endpoint (requires HTTP server), polling (inefficient)

### ADR-003: Type Sync Strategy
- **Decision**: Rust as source of truth, generate TS types
- **Rationale**: Rust types are serialized to JSON, TS consumes JSON
- **Alternatives**: TS as source (requires manual Rust sync), JSON Schema (adds layer)

---

## Estimated Effort

| Priority | Effort | Impact |
|----------|--------|--------|
| P1: Agent Execution | 2-3 weeks | Critical - enables core functionality |
| P2: Heartbeat Engine | 1 week | Critical - enables automation |
| P3: Real-time Events | 3-5 days | High - enables responsive UI |
| P4: Approval System | 3-5 days | High - enables governance |
| P5: Type Sync | 2-3 days | Medium - reduces bugs |
| P6: Org Chart | 2-3 days | Medium - improves UX |
| P7: API Gap Closure | 1-2 weeks | Medium - feature parity |
| P8: Migrations | 1-2 days | Low - future maintenance |

**Total: 6-10 weeks** for full feature parity with previous server architecture.

---

## Recommended Order

1. **P1: Agent Execution** - Nothing works without this
2. **P3: Real-time Events** - Enables responsive execution feedback
3. **P2: Heartbeat Engine** - Enables automation on top of execution
4. **P4: Approval System** - Enables governance flows
5. **P6: Org Chart** - Improves team management
6. **P5: Type Sync** - Reduces ongoing friction
7. **P7: API Gap Closure** - Feature completeness
8. **P8: Migrations** - Technical debt cleanup
