pub mod types;
pub mod session_codec;
pub mod claude_local;
pub mod process;

use std::collections::HashMap;
use std::sync::Arc;
pub use types::*;
pub use session_codec::{SessionCodec, ClaudeSessionCodec, PassthroughSessionCodec, SessionSummary, SessionDetails};
pub use claude_local::ClaudeLocalAdapter;
pub use process::ProcessAdapter;

/// Registry of available adapters
pub struct AdapterRegistry {
    adapters: HashMap<String, Arc<dyn Adapter>>,
    session_codecs: HashMap<String, Arc<dyn SessionCodec>>,
}

impl AdapterRegistry {
    pub fn new() -> Self {
        let mut registry = Self {
            adapters: HashMap::new(),
            session_codecs: HashMap::new(),
        };

        // Register built-in adapters
        registry.register_adapter(Arc::new(ClaudeLocalAdapter::new()));
        registry.register_adapter(Arc::new(ProcessAdapter::new()));

        // Register session codecs
        registry.register_session_codec("claude_local", Arc::new(ClaudeSessionCodec));
        registry.register_session_codec("process", Arc::new(PassthroughSessionCodec));

        registry
    }

    /// Register an adapter
    pub fn register_adapter(&mut self, adapter: Arc<dyn Adapter>) {
        self.adapters.insert(adapter.adapter_type().to_string(), adapter);
    }

    /// Register a session codec
    pub fn register_session_codec(&mut self, adapter_type: &str, codec: Arc<dyn SessionCodec>) {
        self.session_codecs.insert(adapter_type.to_string(), codec);
    }

    /// Get an adapter by type
    pub fn get_adapter(&self, adapter_type: &str) -> Option<Arc<dyn Adapter>> {
        self.adapters.get(adapter_type).cloned()
    }

    /// Get a session codec by adapter type
    pub fn get_session_codec(&self, adapter_type: &str) -> Option<Arc<dyn SessionCodec>> {
        self.session_codecs.get(adapter_type).cloned()
    }

    /// List available adapter types
    pub fn list_adapter_types(&self) -> Vec<String> {
        self.adapters.keys().cloned().collect()
    }

    /// Test if an adapter's environment is properly configured
    pub fn test_environment(&self, adapter_type: &str, config: &AdapterConfig) -> Option<AdapterEnvironmentTest> {
        self.adapters.get(adapter_type).map(|a| a.test_environment(config))
    }

    /// List skills available from an adapter
    pub fn list_adapter_skills(&self, adapter_type: &str, config: &AdapterConfig) -> Vec<AdapterSkillInfo> {
        self.adapters.get(adapter_type)
            .map(|a| a.list_skills(config))
            .unwrap_or_default()
    }

    /// Sync skills from an adapter to the database
    pub fn sync_adapter_skills(&self, db: &crate::db::Database, adapter_type: &str, config: &AdapterConfig) -> crate::error::Result<Vec<AdapterSkillInfo>> {
        match self.adapters.get(adapter_type) {
            Some(adapter) => adapter.sync_skills(db, config),
            None => Ok(vec![]),
        }
    }

    /// List sessions for an adapter type
    pub fn list_adapter_sessions(&self, adapter_type: &str) -> Vec<SessionSummary> {
        self.session_codecs.get(adapter_type)
            .map(|codec| codec.list_sessions())
            .unwrap_or_default()
    }

    /// Get detailed session info
    pub fn get_adapter_session(&self, adapter_type: &str, session_id: &str) -> Option<SessionDetails> {
        self.session_codecs.get(adapter_type)
            .and_then(|codec| codec.get_session(session_id))
    }

    /// Delete a session
    pub fn delete_adapter_session(&self, adapter_type: &str, session_id: &str) -> bool {
        self.session_codecs.get(adapter_type)
            .map(|codec| codec.delete_session(session_id))
            .unwrap_or(false)
    }
}

impl Default for AdapterRegistry {
    fn default() -> Self {
        Self::new()
    }
}
