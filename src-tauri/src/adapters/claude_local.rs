use std::collections::HashMap;
use std::process::Command;
use serde::Deserialize;
use crate::runtime::ProcessConfig;
use crate::db::Database;
use crate::error::Result;
use super::types::{Adapter, AdapterConfig, AdapterExecutionContext, AdapterExecutionResult, AdapterEnvironmentTest, AdapterSkillInfo, TokenUsage};

/// Claude CLI adapter for executing Claude locally
pub struct ClaudeLocalAdapter;

/// Parsed message from Claude's stream-json output
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type")]
#[serde(rename_all = "snake_case")]
enum ClaudeStreamMessage {
    System {
        session_id: Option<String>,
    },
    Result {
        result: Option<Vec<ContentBlock>>,
        cost_usd: Option<f64>,
    },
    ResultMessage {
        content: Option<String>,
    },
    Assistant {
        message: Option<AssistantMessage>,
    },
    Usage {
        input_tokens: Option<i64>,
        output_tokens: Option<i64>,
    },
    Summary {
        cost_usd: Option<f64>,
        usage: Option<UsageInfo>,
    },
    Error {
        error: Option<ErrorInfo>,
    },
}

#[derive(Debug, Clone, Deserialize)]
struct ContentBlock {
    #[serde(rename = "type")]
    block_type: Option<String>,
    text: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct AssistantMessage {
    content: Option<Vec<ContentBlock>>,
    usage: Option<UsageInfo>,
}

#[derive(Debug, Clone, Deserialize)]
struct UsageInfo {
    input_tokens: Option<i64>,
    output_tokens: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
struct ErrorInfo {
    #[serde(rename = "type")]
    error_type: Option<String>,
    message: Option<String>,
}

impl ClaudeLocalAdapter {
    pub fn new() -> Self {
        Self
    }

    /// Build environment variables for Cohalo context
    fn build_cohalo_env(ctx: &AdapterExecutionContext) -> HashMap<String, String> {
        let mut env = HashMap::new();
        env.insert("COHALO_AGENT_ID".to_string(), ctx.agent_id.clone());
        env.insert("COHALO_COMPANY_ID".to_string(), ctx.company_id.clone());
        env.insert("COHALO_RUN_ID".to_string(), ctx.run_id.clone());
        env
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
        result
    }

    /// Parse stream-json output to extract session ID, usage, cost, etc.
    fn parse_stream_json_output(stdout: &str, _stderr: &str, exit_code: Option<i32>, timed_out: bool) -> AdapterExecutionResult {
        let mut session_id: Option<String> = None;
        let mut output_text = String::new();
        let mut input_tokens: i64 = 0;
        let mut output_tokens: i64 = 0;
        let mut cost_usd: Option<f64> = None;
        let mut error_message: Option<String> = None;

        // Parse each line as JSON
        for line in stdout.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }

            // Try to parse as a Claude stream message
            if let Ok(msg) = serde_json::from_str::<ClaudeStreamMessage>(line) {
                match msg {
                    ClaudeStreamMessage::System { session_id: sid } => {
                        session_id = sid;
                    }
                    ClaudeStreamMessage::Result { result, cost_usd: cost } => {
                        cost_usd = cost;
                        if let Some(blocks) = result {
                            for block in blocks {
                                if block.block_type.as_deref() == Some("text") {
                                    if let Some(text) = block.text {
                                        output_text.push_str(&text);
                                    }
                                }
                            }
                        }
                    }
                    ClaudeStreamMessage::ResultMessage { content } => {
                        if let Some(text) = content {
                            output_text.push_str(&text);
                        }
                    }
                    ClaudeStreamMessage::Assistant { message } => {
                        if let Some(msg) = message {
                            if let Some(usage) = msg.usage {
                                input_tokens += usage.input_tokens.unwrap_or(0);
                                output_tokens += usage.output_tokens.unwrap_or(0);
                            }
                            if let Some(content) = msg.content {
                                for block in content {
                                    if let Some(text) = block.text {
                                        output_text.push_str(&text);
                                    }
                                }
                            }
                        }
                    }
                    ClaudeStreamMessage::Usage { input_tokens: it, output_tokens: ot } => {
                        input_tokens += it.unwrap_or(0);
                        output_tokens += ot.unwrap_or(0);
                    }
                    ClaudeStreamMessage::Summary { cost_usd: cost, usage } => {
                        cost_usd = cost;
                        if let Some(u) = usage {
                            input_tokens += u.input_tokens.unwrap_or(0);
                            output_tokens += u.output_tokens.unwrap_or(0);
                        }
                    }
                    ClaudeStreamMessage::Error { error } => {
                        if let Some(err) = error {
                            error_message = Some(err.message.unwrap_or_else(|| "Unknown error".to_string()));
                        }
                    }
                }
            }
        }

        // If no structured output was captured, use raw stdout
        if output_text.is_empty() && !stdout.is_empty() {
            output_text = stdout.to_string();
        }

        // Calculate cost in cents
        let cost_cents = cost_usd.map(|c| (c * 100.0) as i32);

        let success = !timed_out && exit_code == Some(0) && error_message.is_none();
        let usage = if input_tokens > 0 || output_tokens > 0 {
            Some(TokenUsage {
                input_tokens,
                output_tokens,
                total_tokens: input_tokens + output_tokens,
            })
        } else {
            None
        };

        AdapterExecutionResult {
            success,
            exit_code,
            session_id,
            session_display_id: None, // Will be computed by session codec
            usage,
            cost_cents,
            output: output_text,
            error: error_message.or_else(|| {
                if timed_out {
                    Some("Execution timed out".to_string())
                } else if exit_code != Some(0) {
                    Some(format!("Process exited with code {:?}", exit_code))
                } else {
                    None
                }
            }),
            timed_out,
        }
    }
}

impl Default for ClaudeLocalAdapter {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl Adapter for ClaudeLocalAdapter {
    fn adapter_type(&self) -> &str {
        "claude_local"
    }

    fn build_config(
        &self,
        ctx: &AdapterExecutionContext,
        config: &AdapterConfig,
    ) -> ProcessConfig {
        let command = config.command.clone().unwrap_or_else(|| "claude".to_string());
        let model = config.model.clone().or(ctx.model.clone()).unwrap_or_else(|| "claude-sonnet-4-20250514".to_string());

        // Build arguments
        let mut args = vec![
            "--print".to_string(),
            "-".to_string(), // Read from stdin
            "--output-format".to_string(),
            "stream-json".to_string(),
            "--verbose".to_string(),
            "--model".to_string(),
            model,
        ];

        // Add session resume if we have session params
        if let Some(ref params) = ctx.session_params {
            if let Some(sid) = params.get("session_id").and_then(|v| v.as_str()) {
                args.push("--resume".to_string());
                args.push(sid.to_string());
            }
        }

        // Render any custom args from config
        if let Some(ref template_args) = config.args_template {
            for arg in template_args {
                args.push(Self::render_template(arg, ctx));
            }
        }

        // Build environment
        let mut env = Self::build_cohalo_env(ctx);
        if let Some(ref config_env) = config.env {
            env.extend(config_env.clone());
        }

        // Build stdin content
        let stdin = ctx.input.clone();

        ProcessConfig {
            command,
            args,
            cwd: ctx.workspace_path.clone(),
            env,
            timeout_sec: config.timeout_sec.unwrap_or(300), // 5 min default
            stdin,
            max_output_bytes: None, // Use default limit
        }
    }

    fn parse_output(
        &self,
        stdout: &str,
        stderr: &str,
        exit_code: Option<i32>,
        timed_out: bool,
    ) -> AdapterExecutionResult {
        Self::parse_stream_json_output(stdout, stderr, exit_code, timed_out)
    }

    fn test_environment(&self, config: &AdapterConfig) -> AdapterEnvironmentTest {
        let command = config.command.clone().unwrap_or_else(|| "claude".to_string());

        // Check if CLI exists
        let cli_found = Command::new(&command)
            .arg("--version")
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false);

        if !cli_found {
            return AdapterEnvironmentTest {
                valid: false,
                cli_found: false,
                api_key_found: false,
                cwd_valid: false,
                error: Some(format!("Claude CLI '{}' not found. Please install Claude.", command)),
                available_models: vec![],
            };
        }

        // Check for API key (ANTHROPIC_API_KEY or ANTHROPIC_API_KEY_FILE)
        let api_key_found = std::env::var("ANTHROPIC_API_KEY").is_ok()
            || std::env::var("ANTHROPIC_API_KEY_FILE").is_ok();

        // Try to get available models
        let mut available_models = vec![];
        if let Ok(output) = Command::new(&command)
            .arg("models")
            .arg("list")
            .arg("--json")
            .output()
        {
            if output.status.success() {
                if let Ok(models) = serde_json::from_slice::<serde_json::Value>(&output.stdout) {
                    if let Some(arr) = models.as_array() {
                        for m in arr {
                            if let Some(name) = m.get("name").and_then(|n| n.as_str()) {
                                available_models.push(name.to_string());
                            }
                        }
                    }
                }
            }
        }

        // If no models from CLI, use default models
        if available_models.is_empty() {
            available_models = vec![
                "claude-sonnet-4-20250514".to_string(),
                "claude-opus-4-5-20251114".to_string(),
                "claude-haiku-4-20250514".to_string(),
            ];
        }

        AdapterEnvironmentTest {
            valid: cli_found,
            cli_found,
            api_key_found,
            cwd_valid: true, // Will be validated at runtime with actual cwd
            error: None,
            available_models,
        }
    }

    fn list_skills(&self, _config: &AdapterConfig) -> Vec<AdapterSkillInfo> {
        // Claude CLI doesn't have a native skill system like other adapters
        // Return empty list - skills are managed through the skill catalog
        vec![]
    }

    fn sync_skills(&self, _db: &Database, _config: &AdapterConfig) -> Result<Vec<AdapterSkillInfo>> {
        // Claude CLI doesn't have a native skill system
        // Skills are managed through the skill catalog
        Ok(vec![])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_stream_json_with_session() {
        let stdout = r#"{"type":"system","session_id":"abc123"}
{"type":"assistant","message":{"content":[{"type":"text","text":"Hello!"}],"usage":{"input_tokens":10,"output_tokens":5}}}
{"type":"summary","cost_usd":0.01}"#;

        let result = ClaudeLocalAdapter::parse_stream_json_output(stdout, "", Some(0), false);

        assert_eq!(result.session_id, Some("abc123".to_string()));
        assert!(result.success);
        assert_eq!(result.output, "Hello!");
        assert_eq!(result.cost_cents, Some(1));
        assert!(result.usage.is_some());
        let usage = result.usage.unwrap();
        assert_eq!(usage.input_tokens, 10);
        assert_eq!(usage.output_tokens, 5);
    }
}
