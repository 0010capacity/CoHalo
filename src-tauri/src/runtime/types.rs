use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use chrono::{DateTime, Utc};
use ts_rs::TS;

/// Default maximum output size (10 MB)
pub const DEFAULT_MAX_OUTPUT_BYTES: usize = 10 * 1024 * 1024;

/// Configuration for spawning a process
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ProcessConfig {
    /// The command to execute (e.g., "claude", "node", "/usr/bin/python3")
    pub command: String,
    /// Arguments to pass to the command
    pub args: Vec<String>,
    /// Working directory for the process
    pub cwd: String,
    /// Environment variables to set
    pub env: HashMap<String, String>,
    /// Timeout in seconds (0 = no timeout)
    #[serde(default)]
    pub timeout_sec: u64,
    /// Optional stdin content to pass to the process
    pub stdin: Option<String>,
    /// Maximum output size in bytes (None = use default 10MB)
    #[serde(default)]
    pub max_output_bytes: Option<usize>,
}

/// Result of a completed process
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ProcessResult {
    /// Exit code (None if killed by signal or timeout)
    pub exit_code: Option<i32>,
    /// Signal that killed the process (if any)
    pub signal: Option<String>,
    /// Whether the process was killed due to timeout
    pub timed_out: bool,
    /// Accumulated stdout content
    pub stdout: String,
    /// Accumulated stderr content
    pub stderr: String,
    /// Whether stdout was truncated due to size limit
    #[serde(default)]
    pub stdout_truncated: bool,
    /// Whether stderr was truncated due to size limit
    #[serde(default)]
    pub stderr_truncated: bool,
}

/// A chunk of streaming output from a running process
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamChunk {
    /// Run/process ID this chunk belongs to
    pub run_id: String,
    /// Company ID for event routing
    pub company_id: String,
    /// Stream type: "stdout" or "stderr"
    pub stream: String,
    /// Content of the chunk
    pub content: String,
    /// Timestamp when this chunk was captured
    pub timestamp: DateTime<Utc>,
}

/// Status of a running process
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ProcessStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
    Timeout,
}

/// Tracking info for an active process
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub id: String,
    pub company_id: String,
    pub agent_id: String,
    pub status: ProcessStatus,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub pid: Option<u32>,
}

impl Default for ProcessConfig {
    fn default() -> Self {
        Self {
            command: String::new(),
            args: Vec::new(),
            cwd: ".".to_string(),
            env: HashMap::new(),
            timeout_sec: 0,
            stdin: None,
            max_output_bytes: None,
        }
    }
}
