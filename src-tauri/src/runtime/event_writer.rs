use chrono::Utc;
use rusqlite::Connection;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::Arc;
use crate::error::Result;

/// Writer for persisting heartbeat run events to the database
pub struct RunEventWriter {
    run_id: String,
    db_path: String,
    seq: Arc<AtomicI32>,
}

impl RunEventWriter {
    /// Create a new event writer for a run
    pub fn new(run_id: String, db_path: String) -> Self {
        Self {
            run_id,
            db_path,
            seq: Arc::new(AtomicI32::new(0)),
        }
    }

    /// Write a stream event (stdout/stderr) to the database
    pub fn write_stream_event(&self, stream: &str, content: &str) -> Result<()> {
        let seq = self.seq.fetch_add(1, Ordering::SeqCst);
        let conn = Connection::open(&self.db_path)?;
        let now = Utc::now().to_rfc3339();
        let id = format!("{}-{}", self.run_id, seq);

        conn.execute(
            "INSERT INTO heartbeat_run_events (id, run_id, seq, event_type, stream, content, created_at)
             VALUES (?, ?, ?, 'stream', ?, ?, ?)",
            rusqlite::params![id, self.run_id, seq, stream, content, now],
        )?;

        Ok(())
    }

    /// Write a structured event (tool_use, tool_result, etc.) to the database
    pub fn write_structured_event(
        &self,
        event_type: &str,
        payload: &serde_json::Value,
    ) -> Result<()> {
        let seq = self.seq.fetch_add(1, Ordering::SeqCst);
        let conn = Connection::open(&self.db_path)?;
        let now = Utc::now().to_rfc3339();
        let id = format!("{}-{}", self.run_id, seq);

        conn.execute(
            "INSERT INTO heartbeat_run_events (id, run_id, seq, event_type, payload, created_at)
             VALUES (?, ?, ?, ?, ?, ?)",
            rusqlite::params![
                id,
                self.run_id,
                seq,
                event_type,
                serde_json::to_string(payload)?,
                now
            ],
        )?;

        Ok(())
    }

    /// Get the current sequence number
    pub fn current_seq(&self) -> i32 {
        self.seq.load(Ordering::SeqCst)
    }

    /// Clone with shared state
    pub fn clone_shared(&self) -> Self {
        Self {
            run_id: self.run_id.clone(),
            db_path: self.db_path.clone(),
            seq: self.seq.clone(),
        }
    }
}
