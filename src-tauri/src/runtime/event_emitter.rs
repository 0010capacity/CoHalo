use tauri::{AppHandle, Emitter};
use serde::Serialize;
use crate::runtime::types::StreamChunk;

/// Wrapper for emitting events to the frontend via Tauri
pub struct EventEmitter {
    app: AppHandle,
}

impl EventEmitter {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }

    /// Emit an event to a company-specific channel
    pub fn emit_company_event<T: Serialize + Clone>(
        &self,
        company_id: &str,
        event_type: &str,
        payload: T,
    ) -> Result<(), String> {
        let event_name = format!("company:{}", company_id);
        let full_payload = serde_json::json!({
            "type": event_type,
            "payload": payload,
        });

        self.app
            .emit(&event_name, &full_payload)
            .map_err(|e| format!("Failed to emit event: {}", e))?;

        Ok(())
    }

    /// Emit a stream chunk for heartbeat run output
    pub fn emit_stream_chunk(&self, chunk: &StreamChunk) -> Result<(), String> {
        self.emit_company_event(
            &chunk.company_id,
            "heartbeat.run.log",
            chunk,
        )
    }

    /// Emit a status update for a heartbeat run
    pub fn emit_run_status(
        &self,
        company_id: &str,
        run_id: &str,
        status: &str,
        finished_at: Option<String>,
    ) -> Result<(), String> {
        self.emit_company_event(
            company_id,
            "heartbeat.run.status",
            serde_json::json!({
                "run_id": run_id,
                "status": status,
                "finished_at": finished_at,
            }),
        )
    }

    /// Emit an agent status update
    pub fn emit_agent_status(
        &self,
        company_id: &str,
        agent_id: &str,
        status: &str,
    ) -> Result<(), String> {
        self.emit_company_event(
            company_id,
            "agent.status",
            serde_json::json!({
                "agent_id": agent_id,
                "status": status,
            }),
        )
    }

    /// Emit a heartbeat run event (structured event during execution)
    pub fn emit_run_event(
        &self,
        company_id: &str,
        run_id: &str,
        seq: i32,
        event_type: &str,
        message: &str,
    ) -> Result<(), String> {
        self.emit_company_event(
            company_id,
            "heartbeat.run.event",
            serde_json::json!({
                "run_id": run_id,
                "seq": seq,
                "event_type": event_type,
                "message": message,
            }),
        )
    }

    /// Emit an activity log event
    pub fn emit_activity(&self, company_id: &str, activity: serde_json::Value) -> Result<(), String> {
        self.emit_company_event(company_id, "activity.logged", activity)
    }
}
