# Tauri Agent Execution Engine - Architecture Review

## Critical Issues Found

### 1. Session Resumption Not Implemented
**Location**: `src-tauri/src/commands/agents.rs:211`

```rust
session_params: None, // TODO: Load from task sessions
```

**Problem**: Agent execution does not load existing session parameters from `agent_task_sessions` table, so conversation continuity is broken.

**Fix Required**:
- Query `agent_task_sessions` using `(agent_id, task_key)`
- Pass session_params to AdapterExecutionContext
- After execution, save new session_id back to agent_task_sessions

---

### 2. Agent Runtime State Not Updated
**Location**: `src-tauri/src/commands/agents.rs:invoke_agent`

**Problem**: The `agent_runtime_state` table is never updated during agent execution. Status tracking (idle/busy/running) doesn't work.

**Fix Required**:
- Create/update agent_runtime_state record at start of execution
- Set `status = 'running'`, `current_run_id`
- Update after completion: `status`, `last_run_at`, `last_run_status`, `consecutive_failures`, `total_runs`, `total_cost_cents`

---

### 3. Heartbeat Run Events Not Written During Execution
**Location**: `src-tauri/src/runtime/process_registry.rs`

**Problem**: Output streaming emits Tauri events but doesn't write to `heartbeat_run_events` table. Events are lost if frontend isn't connected.

**Fix Required**:
- Write each stdout/stderr line to heartbeat_run_events
- Include seq number for ordering
- Or create a separate background task that listens and persists

---

### 4. Async Trait Not Used
**Location**: `src-tauri/src/adapters/types.rs:78`

```rust
#[async_trait::async_trait]
pub trait Adapter: Send + Sync {
    fn adapter_type(&self) -> &str;  // NOT async
    fn build_config(...) -> ProcessConfig;  // NOT async
    fn parse_output(...) -> AdapterExecutionResult;  // NOT async
}
```

**Problem**: `async_trait` is imported but methods are not async. Either remove the macro or make methods async for future compatibility.

**Recommendation**: Remove `#[async_trait::async_trait]` since methods are synchronous.

---

### 5. Session Codec Never Used
**Location**: `src-tauri/src/adapters/session_codec.rs`

**Problem**: Session codecs are registered in AdapterRegistry but never called. The `get_session_codec()` method exists but is unused.

**Fix Required**:
- Use session codec to deserialize stored session params before execution
- Use session codec to serialize new session params after execution
- Get display_id from codec for UI

---

### 6. Frontend API Parameter Naming Mismatch
**Location**: `src/api/tauri-client.ts`

```typescript
// Frontend sends:
testSpawnProcess: (command: string, args: string[], cwd?: string, timeoutSec?: number) =>
    tauriApi.post("test_spawn_process", { command, args, cwd, timeoutSec })
```

```rust
// Rust expects:
pub async fn test_spawn_process(
    command: String,
    args: Vec<String>,
    cwd: Option<String>,
    timeout_sec: Option<u64>,  // snake_case!
) -> Result<ProcessResult>
```

**Problem**: Tauri command expects `timeout_sec` but frontend sends `timeoutSec`. Parameters won't match.

**Fix Required**: Ensure frontend uses snake_case for Tauri commands OR use serde rename.

---

### 7. Invoke Agent Blocking
**Location**: `src-tauri/src/commands/agents.rs:invoke_agent`

```rust
// Wait for completion
let result = registry.wait_with_output(&run_id, ...)?;
```

**Problem**: `invoke_agent` blocks until process completes. For long-running agents (5+ minutes), this blocks the Tauri command and may cause frontend timeout.

**Recommendation**:
- Split into two commands: `start_agent_invocation` and `get_invocation_result`
- Or use async background task with polling

---

### 8. Missing Error Types in AppError
**Location**: `src-tauri/src/error.rs`

```rust
pub enum AppError {
    Database(...),
    Io(...),
    Serialization(...),
    NotFound(String),
    Validation(String),
    Unauthorized,  // Never used
    Internal(String),
}
```

**Problem**: No specific error type for process/adapter failures.

**Recommendation**: Add `ProcessError(String)` variant for better error handling.

---

### 9. No Process Output Size Limits
**Location**: `src-tauri/src/runtime/process_registry.rs`

```rust
let mut stdout_content = String::new();
// ... unlimited accumulation
for line in stdout_reader.lines() {
    stdout_content.push_str(&l);
}
```

**Problem**: Very verbose agent output could exhaust memory. No truncation or size limits.

**Recommendation**: Add max_output_bytes config and truncate with indicator.

---

### 10. Frontend Types May Not Match Rust Types
**Location**: `src/api/heartbeat-types.ts`, `src/api/wakeup-types.ts`

**Problem**: TypeScript types are manually defined and may drift from Rust types.

**Recommendation**: Use ts-rs crate to auto-generate TypeScript types from Rust structs.

---

## Implementation Gaps

### Gap 1: Wakeup Queue Processor
- wakeup requests can be created, but no background processor exists
- Need a scheduler that claims and executes pending wakeup requests

### Gap 2: Event Replay
- If frontend reconnects, it misses events that occurred during disconnection
- Need event persistence and replay mechanism

### Gap 3: Cost Tracking
- Cost is parsed from output but not aggregated anywhere
- Need to update agent's spent_monthly_cents

### Gap 4: Approval Integration
- Adapter can create approval requests, but no implementation exists
- Need approval workflow in Tauri

---

## Recommended Priority Fixes

| Priority | Issue | Impact |
|----------|-------|--------|
| P0 | Session resumption | Agents lose context between runs |
| P0 | Agent runtime state | UI can't show agent status |
| P0 | Parameter naming | Commands will fail |
| P1 | Heartbeat run events | Events lost on disconnect |
| P1 | Blocking invoke | UI freezes for long runs |
| P2 | Session codec usage | Session IDs not displayed |
| P2 | Output size limits | Memory exhaustion risk |

---

## Proposed Fix Order

1. Fix parameter naming (use snake_case in frontend)
2. Implement session resumption in invoke_agent
3. Update agent_runtime_state during execution
4. Write heartbeat_run_events during streaming
5. Split invoke_agent into async start/poll pattern
6. Add output size limits
