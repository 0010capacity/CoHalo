use std::collections::HashMap;
use std::process::Command;
use crate::runtime::ProcessConfig;
use crate::db::Database;
use crate::error::Result;
use super::types::{Adapter, AdapterConfig, AdapterExecutionContext, AdapterExecutionResult, AdapterEnvironmentTest, AdapterSkillInfo};

/// Generic process adapter for running arbitrary commands
pub struct ProcessAdapter;

impl ProcessAdapter {
    pub fn new() -> Self {
        Self
    }

    /// Render template strings with context variables
    fn render_template(template: &str, ctx: &AdapterExecutionContext) -> String {
        let mut result = template.to_string();
        result = result.replace("{{agent.id}}", &ctx.agent_id);
        result = result.replace("{{company.id}}", &ctx.company_id);
        result = result.replace("{{run.id}}", &ctx.run_id);
        if let Some(ref task_key) = ctx.task_key {
            result = result.replace("{{task.key}}", task_key);
        }
        if let Some(ref input) = ctx.input {
            result = result.replace("{{input}}", input);
        }
        result
    }
}

impl Default for ProcessAdapter {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl Adapter for ProcessAdapter {
    fn adapter_type(&self) -> &str {
        "process"
    }

    fn build_config(
        &self,
        ctx: &AdapterExecutionContext,
        config: &AdapterConfig,
    ) -> ProcessConfig {
        let command = config.command.clone().unwrap_or_else(|| "echo".to_string());

        // Render args template
        let args: Vec<String> = config.args_template
            .as_ref()
            .map(|template_args| {
                template_args.iter()
                    .map(|arg| Self::render_template(arg, ctx))
                    .collect()
            })
            .unwrap_or_default();

        // Build environment with Cohalo context
        let mut env = HashMap::new();
        env.insert("COHALO_AGENT_ID".to_string(), ctx.agent_id.clone());
        env.insert("COHALO_COMPANY_ID".to_string(), ctx.company_id.clone());
        env.insert("COHALO_RUN_ID".to_string(), ctx.run_id.clone());

        // Add config env
        if let Some(ref config_env) = config.env {
            env.extend(config_env.clone());
        }

        ProcessConfig {
            command,
            args,
            cwd: ctx.workspace_path.clone(),
            env,
            timeout_sec: config.timeout_sec.unwrap_or(60),
            stdin: ctx.input.clone(),
            max_output_bytes: None, // Use default limit
        }
    }

    fn parse_output(
        &self,
        stdout: &str,
        _stderr: &str,
        exit_code: Option<i32>,
        timed_out: bool,
    ) -> AdapterExecutionResult {
        let success = !timed_out && exit_code == Some(0);

        AdapterExecutionResult {
            success,
            exit_code,
            session_id: None,
            session_display_id: None,
            usage: None,
            cost_cents: None,
            output: stdout.to_string(),
            error: if timed_out {
                Some("Execution timed out".to_string())
            } else if exit_code != Some(0) {
                Some(format!("Process exited with code {:?}", exit_code))
            } else {
                None
            },
            timed_out,
        }
    }

    fn test_environment(&self, config: &AdapterConfig) -> AdapterEnvironmentTest {
        let command = config.command.clone().unwrap_or_else(|| "echo".to_string());

        // Check if CLI exists
        let cli_found = Command::new("sh")
            .arg("-c")
            .arg(format!("command -v {} > /dev/null 2>&1", command))
            .status()
            .map(|s| s.success())
            .unwrap_or(false);

        if !cli_found {
            return AdapterEnvironmentTest {
                valid: false,
                cli_found: false,
                api_key_found: true, // Process adapter doesn't need API keys
                cwd_valid: false,
                error: Some(format!("Command '{}' not found. Please ensure it is installed and in PATH.", command)),
                available_models: vec![],
            };
        }

        AdapterEnvironmentTest {
            valid: true,
            cli_found: true,
            api_key_found: true,
            cwd_valid: true,
            error: None,
            available_models: vec![],
        }
    }

    fn list_skills(&self, _config: &AdapterConfig) -> Vec<AdapterSkillInfo> {
        // Process adapter doesn't have native skills
        vec![]
    }

    fn sync_skills(&self, _db: &Database, _config: &AdapterConfig) -> Result<Vec<AdapterSkillInfo>> {
        // Process adapter doesn't have native skills
        Ok(vec![])
    }
}
