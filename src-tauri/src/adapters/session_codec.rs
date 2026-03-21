use std::collections::HashMap;
use serde::{Deserialize, Serialize};

/// Summary of a session for listing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionSummary {
    pub session_id: String,
    pub display_id: Option<String>,
    pub task_key: Option<String>,
    pub last_used_at: String,
}

/// Detailed session information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionDetails {
    pub session_id: String,
    pub display_id: Option<String>,
    pub task_key: Option<String>,
    pub params: HashMap<String, serde_json::Value>,
    pub last_used_at: String,
    pub created_at: Option<String>,
}

/// Trait for encoding/decoding session parameters for different adapters
pub trait SessionCodec: Send + Sync {
    /// Deserialize session parameters from stored string
    fn deserialize(&self, raw: &str) -> Option<HashMap<String, serde_json::Value>>;

    /// Serialize session parameters to string for storage
    fn serialize(&self, params: &HashMap<String, serde_json::Value>) -> Option<String>;

    /// Get a human-readable display ID from session params
    fn get_display_id(&self, params: &HashMap<String, serde_json::Value>) -> Option<String>;

    /// Get the primary session identifier
    fn get_session_id(&self, params: &HashMap<String, serde_json::Value>) -> Option<String>;

    /// List all sessions stored for this codec
    fn list_sessions(&self) -> Vec<SessionSummary>;

    /// Get detailed session info by session_id
    fn get_session(&self, session_id: &str) -> Option<SessionDetails>;

    /// Delete a session by session_id
    fn delete_session(&self, session_id: &str) -> bool;
}

/// Session codec for Claude CLI (uses session IDs from stream-json output)
pub struct ClaudeSessionCodec;

impl SessionCodec for ClaudeSessionCodec {
    fn deserialize(&self, raw: &str) -> Option<HashMap<String, serde_json::Value>> {
        serde_json::from_str(raw).ok()
    }

    fn serialize(&self, params: &HashMap<String, serde_json::Value>) -> Option<String> {
        serde_json::to_string(params).ok()
    }

    fn get_display_id(&self, params: &HashMap<String, serde_json::Value>) -> Option<String> {
        params.get("session_id")
            .and_then(|v| v.as_str())
            .map(|s| {
                // Truncate session ID for display
                if s.len() > 12 {
                    format!("{}...", &s[..12])
                } else {
                    s.to_string()
                }
            })
    }

    fn get_session_id(&self, params: &HashMap<String, serde_json::Value>) -> Option<String> {
        params.get("session_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
    }

    fn list_sessions(&self) -> Vec<SessionSummary> {
        // Sessions are stored in agent_task_sessions table, queried through commands
        vec![]
    }

    fn get_session(&self, _session_id: &str) -> Option<SessionDetails> {
        // Sessions are stored in agent_task_sessions table, queried through commands
        None
    }

    fn delete_session(&self, _session_id: &str) -> bool {
        // Sessions are stored in agent_task_sessions table, deleted through commands
        false
    }
}

/// Session codec for generic process adapter (no session support)
pub struct PassthroughSessionCodec;

impl SessionCodec for PassthroughSessionCodec {
    fn deserialize(&self, _raw: &str) -> Option<HashMap<String, serde_json::Value>> {
        None
    }

    fn serialize(&self, _params: &HashMap<String, serde_json::Value>) -> Option<String> {
        None
    }

    fn get_display_id(&self, _params: &HashMap<String, serde_json::Value>) -> Option<String> {
        None
    }

    fn get_session_id(&self, _params: &HashMap<String, serde_json::Value>) -> Option<String> {
        None
    }

    fn list_sessions(&self) -> Vec<SessionSummary> {
        vec![]
    }

    fn get_session(&self, _session_id: &str) -> Option<SessionDetails> {
        None
    }

    fn delete_session(&self, _session_id: &str) -> bool {
        false
    }
}
