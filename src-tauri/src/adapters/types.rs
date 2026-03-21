use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use ts_rs::TS;

/// Information about a skill supported by an adapter
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AdapterSkillInfo {
    pub name: String,
    pub description: String,
    pub category: String,
}

/// Context passed to an adapter when invoking an agent
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AdapterExecutionContext {
    /// Agent ID
    pub agent_id: String,
    /// Company ID
    pub company_id: String,
    /// Run ID for this execution
    pub run_id: String,
    /// Working directory for execution
    pub workspace_path: String,
    /// Environment variables from adapter config
    pub env: HashMap<String, String>,
    /// Model to use (if applicable)
    pub model: Option<String>,
    /// System prompt to use
    pub system_prompt: Option<String>,
    /// Input text/prompt for this execution
    pub input: Option<String>,
    /// Session parameters to resume from (if any)
    #[ts(skip)]
    pub session_params: Option<HashMap<String, serde_json::Value>>,
    /// Task key for session association
    pub task_key: Option<String>,
}

/// Result from an adapter execution
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AdapterExecutionResult {
    /// Whether execution was successful
    pub success: bool,
    /// Exit code (if applicable)
    pub exit_code: Option<i32>,
    /// Session ID captured from execution (for resuming)
    pub session_id: Option<String>,
    /// Session display ID (human-readable)
    pub session_display_id: Option<String>,
    /// Token usage (if available)
    pub usage: Option<TokenUsage>,
    /// Cost in cents
    pub cost_cents: Option<i32>,
    /// Output content
    pub output: String,
    /// Error message (if failed)
    pub error: Option<String>,
    /// Whether this was a timeout
    pub timed_out: bool,
}

/// Token usage information
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TokenUsage {
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub total_tokens: i64,
}

/// Configuration for an adapter
#[derive(Debug, Clone, Serialize, Deserialize, Default, TS)]
#[ts(export)]
pub struct AdapterConfig {
    /// Command to execute
    pub command: Option<String>,
    /// Arguments template
    pub args_template: Option<Vec<String>>,
    /// Environment variables
    pub env: Option<HashMap<String, String>>,
    /// Default model
    pub model: Option<String>,
    /// Timeout in seconds
    pub timeout_sec: Option<u64>,
    /// Whether to use session resumption
    pub use_sessions: Option<bool>,
    /// Maximum output size in bytes (None = use default 10MB)
    pub max_output_bytes: Option<usize>,
}

/// Trait for adapter implementations
pub trait Adapter: Send + Sync {
    /// Get the adapter type name
    fn adapter_type(&self) -> &str;

    /// Build the process configuration for execution
    fn build_config(
        &self,
        ctx: &AdapterExecutionContext,
        config: &AdapterConfig,
    ) -> crate::runtime::ProcessConfig;

    /// Parse the output to extract session info, usage, etc.
    fn parse_output(
        &self,
        stdout: &str,
        stderr: &str,
        exit_code: Option<i32>,
        timed_out: bool,
    ) -> AdapterExecutionResult;

    /// Test if the adapter environment is properly configured
    /// Returns Ok if the adapter can execute, Err with details if not
    fn test_environment(&self, config: &AdapterConfig) -> AdapterEnvironmentTest;

    /// List available skills from the adapter (static info)
    fn list_skills(&self, config: &AdapterConfig) -> Vec<AdapterSkillInfo>;

    /// Sync skills from the adapter to the database
    /// Returns the list of skills found/registered
    fn sync_skills(&self, db: &crate::db::Database, config: &AdapterConfig) -> crate::error::Result<Vec<AdapterSkillInfo>>;
}

/// Result of environment testing
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AdapterEnvironmentTest {
    /// Whether the environment is valid
    pub valid: bool,
    /// CLI command exists
    pub cli_found: bool,
    /// API key/config found (if applicable)
    pub api_key_found: bool,
    /// Working directory is valid
    pub cwd_valid: bool,
    /// Error message if not valid
    pub error: Option<String>,
    /// Available models (if applicable)
    pub available_models: Vec<String>,
}
