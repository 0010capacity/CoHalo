use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use chrono::Utc;
use tauri::{AppHandle, Manager};
use crate::error::{AppError, Result};
use super::types::{ProcessConfig, ProcessInfo, ProcessResult, ProcessStatus, StreamChunk, DEFAULT_MAX_OUTPUT_BYTES};
use super::event_emitter::EventEmitter;
use super::event_writer::RunEventWriter;

/// Registry for tracking and managing active processes
pub struct ProcessRegistry {
    processes: Mutex<HashMap<String, ProcessEntry>>,
    app: AppHandle,
    db_path: PathBuf,
}

struct ProcessEntry {
    info: ProcessInfo,
    child: Option<Child>,
}

impl ProcessRegistry {
    pub fn new(app: AppHandle) -> Self {
        let app_data_dir = app.path().app_data_dir()
            .expect("Failed to get app data directory");
        let db_path = app_data_dir.join("cohalo.db");

        Self {
            processes: Mutex::new(HashMap::new()),
            app,
            db_path,
        }
    }

    /// Spawn a new process with streaming output
    pub fn spawn(
        &self,
        id: String,
        company_id: String,
        agent_id: String,
        config: ProcessConfig,
    ) -> Result<ProcessInfo> {
        let child = Command::new(&config.command)
            .args(&config.args)
            .current_dir(&config.cwd)
            .envs(&config.env)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .stdin(Stdio::piped())
            .spawn()
            .map_err(|e| AppError::Internal(format!("Failed to spawn process: {}", e)))?;

        let pid = child.id();
        let started_at = Utc::now();

        let info = ProcessInfo {
            id: id.clone(),
            company_id: company_id.clone(),
            agent_id: agent_id.clone(),
            status: ProcessStatus::Running,
            started_at,
            completed_at: None,
            pid: Some(pid),
        };

        // Store the process entry
        {
            let mut processes = self.processes.lock().unwrap();
            processes.insert(id.clone(), ProcessEntry {
                info: info.clone(),
                child: Some(child),
            });
        }

        // Emit status event
        let emitter = EventEmitter::new(self.app.clone());
        let _ = emitter.emit_run_status(&company_id, &id, "running", None);
        let _ = emitter.emit_agent_status(&company_id, &agent_id, "busy");

        Ok(info)
    }

    /// Write stdin to a running process
    pub fn write_stdin(&self, id: &str, content: &str) -> Result<()> {
        let mut processes = self.processes.lock().unwrap();
        if let Some(entry) = processes.get_mut(id) {
            if let Some(ref mut child) = entry.child {
                if let Some(ref mut stdin) = child.stdin.as_mut() {
                    stdin.write_all(content.as_bytes())
                        .map_err(|e| AppError::Internal(format!("Failed to write stdin: {}", e)))?;
                    stdin.flush()
                        .map_err(|e| AppError::Internal(format!("Failed to flush stdin: {}", e)))?;
                }
            }
        }
        Ok(())
    }

    /// Collect output from a running process and wait for completion
    pub fn wait_with_output(
        &self,
        id: &str,
        timeout_sec: u64,
        max_output_bytes: Option<usize>,
    ) -> Result<ProcessResult> {
        let max_bytes = max_output_bytes.unwrap_or(DEFAULT_MAX_OUTPUT_BYTES);

        let (company_id, agent_id) = {
            let processes = self.processes.lock().unwrap();
            let entry = processes.get(id)
                .ok_or_else(|| AppError::NotFound(format!("Process not found: {}", id)))?;
            (entry.info.company_id.clone(), entry.info.agent_id.clone())
        };

        let emitter = EventEmitter::new(self.app.clone());

        // Create event writer for database persistence
        let event_writer = RunEventWriter::new(
            id.to_string(),
            self.db_path.to_string_lossy().to_string(),
        );

        // Get the child process
        let child = {
            let mut processes = self.processes.lock().unwrap();
            let entry = processes.get_mut(id)
                .ok_or_else(|| AppError::NotFound(format!("Process not found: {}", id)))?;
            entry.child.take()
        };

        let Some(mut child) = child else {
            return Err(AppError::Internal("Process already collected".to_string()));
        };

        // Set up readers for stdout and stderr
        let stdout = child.stdout.take()
            .ok_or_else(|| AppError::Internal("Failed to capture stdout".to_string()))?;
        let stderr = child.stderr.take()
            .ok_or_else(|| AppError::Internal("Failed to capture stderr".to_string()))?;

        let stdout_reader = BufReader::new(stdout);
        let stderr_reader = BufReader::new(stderr);

        let mut stdout_content = String::new();
        let mut stderr_content = String::new();
        let mut stdout_truncated = false;
        let mut stderr_truncated = false;

        // Collect output with timeout
        let start = std::time::Instant::now();
        let timeout = if timeout_sec > 0 {
            Some(Duration::from_secs(timeout_sec))
        } else {
            None
        };

        // Read all output line by line with size limits
        for line in stdout_reader.lines() {
            match line {
                Ok(l) => {
                    // Check if we can add this line without exceeding limit
                    let new_len = stdout_content.len() + l.len() + 1; // +1 for newline
                    if new_len > max_bytes {
                        stdout_truncated = true;
                        break;
                    }

                    stdout_content.push_str(&l);
                    stdout_content.push('\n');

                    // Emit to frontend
                    let chunk = StreamChunk {
                        run_id: id.to_string(),
                        company_id: company_id.clone(),
                        stream: "stdout".to_string(),
                        content: l.clone(),
                        timestamp: Utc::now(),
                    };
                    let _ = emitter.emit_stream_chunk(&chunk);

                    // Persist to database
                    let _ = event_writer.write_stream_event("stdout", &l);
                }
                Err(_) => break,
            }
        }

        for line in stderr_reader.lines() {
            match line {
                Ok(l) => {
                    // Check if we can add this line without exceeding limit
                    let new_len = stderr_content.len() + l.len() + 1;
                    if new_len > max_bytes {
                        stderr_truncated = true;
                        break;
                    }

                    stderr_content.push_str(&l);
                    stderr_content.push('\n');

                    // Emit to frontend
                    let chunk = StreamChunk {
                        run_id: id.to_string(),
                        company_id: company_id.clone(),
                        stream: "stderr".to_string(),
                        content: l.clone(),
                        timestamp: Utc::now(),
                    };
                    let _ = emitter.emit_stream_chunk(&chunk);

                    // Persist to database
                    let _ = event_writer.write_stream_event("stderr", &l);
                }
                Err(_) => break,
            }
        }

        // Wait for process with timeout
        let wait_result = if let Some(t) = timeout {
            loop {
                match child.try_wait() {
                    Ok(Some(status)) => break Ok(status),
                    Ok(None) => {
                        if start.elapsed() > t {
                            let _ = child.kill();
                            break Err(std::io::Error::new(
                                std::io::ErrorKind::TimedOut,
                                "Process timed out"
                            ));
                        }
                        std::thread::sleep(Duration::from_millis(50));
                    }
                    Err(e) => break Err(e),
                }
            }
        } else {
            child.wait()
        };

        // Determine exit status
        let (exit_code, signal, timed_out) = match wait_result {
            Ok(status) => {
                #[cfg(unix)]
                let signal = std::os::unix::process::ExitStatusExt::signal(&status)
                    .map(|s| format!("SIG{}", s));
                #[cfg(not(unix))]
                let signal = None;

                (status.code(), signal, false)
            }
            Err(e) if e.kind() == std::io::ErrorKind::TimedOut => {
                (None, Some("SIGKILL".to_string()), true)
            }
            Err(e) => {
                return Err(AppError::Internal(format!("Failed to wait for process: {}", e)));
            }
        };

        // Update registry
        let finished_at = Utc::now().to_rfc3339();
        {
            let mut processes = self.processes.lock().unwrap();
            if let Some(entry) = processes.get_mut(id) {
                entry.info.status = if timed_out {
                    ProcessStatus::Timeout
                } else if exit_code == Some(0) {
                    ProcessStatus::Completed
                } else {
                    ProcessStatus::Failed
                };
                entry.info.completed_at = Some(Utc::now());
            }
        }

        let final_status = if timed_out { "timeout" } else if exit_code == Some(0) { "completed" } else { "failed" };
        let _ = emitter.emit_run_status(&company_id, id, final_status, Some(finished_at));
        let _ = emitter.emit_agent_status(&company_id, &agent_id, "idle");

        Ok(ProcessResult {
            exit_code,
            signal,
            timed_out,
            stdout: stdout_content,
            stderr: stderr_content,
            stdout_truncated,
            stderr_truncated,
        })
    }

    /// Cancel a running process
    pub fn cancel(&self, id: &str) -> Result<()> {
        let (company_id, agent_id) = {
            let processes = self.processes.lock().unwrap();
            let entry = processes.get(id)
                .ok_or_else(|| AppError::NotFound(format!("Process not found: {}", id)))?;
            (entry.info.company_id.clone(), entry.info.agent_id.clone())
        };

        let mut processes = self.processes.lock().unwrap();
        if let Some(entry) = processes.get_mut(id) {
            if let Some(ref mut child) = entry.child {
                child.kill()
                    .map_err(|e| AppError::Internal(format!("Failed to kill process: {}", e)))?;
            }
            entry.info.status = ProcessStatus::Cancelled;
            entry.info.completed_at = Some(Utc::now());
        }

        let emitter = EventEmitter::new(self.app.clone());
        let finished_at = Utc::now().to_rfc3339();
        let _ = emitter.emit_run_status(&company_id, id, "cancelled", Some(finished_at));
        let _ = emitter.emit_agent_status(&company_id, &agent_id, "idle");

        Ok(())
    }

    /// Get info about a process
    pub fn get_info(&self, id: &str) -> Option<ProcessInfo> {
        let processes = self.processes.lock().unwrap();
        processes.get(id).map(|e| e.info.clone())
    }

    /// Remove a completed process from the registry
    pub fn remove(&self, id: &str) -> Result<()> {
        let mut processes = self.processes.lock().unwrap();
        processes.remove(id)
            .map(|_| ())
            .ok_or_else(|| AppError::NotFound(format!("Process not found: {}", id)))
    }

    /// List all active processes for a company
    pub fn list_by_company(&self, company_id: &str) -> Vec<ProcessInfo> {
        let processes = self.processes.lock().unwrap();
        processes.values()
            .filter(|e| e.info.company_id == company_id)
            .map(|e| e.info.clone())
            .collect()
    }

    /// List all active processes for an agent
    pub fn list_by_agent(&self, agent_id: &str) -> Vec<ProcessInfo> {
        let processes = self.processes.lock().unwrap();
        processes.values()
            .filter(|e| e.info.agent_id == agent_id)
            .map(|e| e.info.clone())
            .collect()
    }

    /// Get the database path (for background thread access)
    pub fn db_path(&self) -> &PathBuf {
        &self.db_path
    }

    /// Get the app handle (for background thread event emission)
    pub fn app_handle(&self) -> &AppHandle {
        &self.app
    }
}
