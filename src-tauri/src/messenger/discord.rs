use log::{info, error, debug};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use uuid::Uuid;

// Discord API types
#[derive(Debug, Deserialize, Serialize)]
struct DiscordMessage {
    id: String,
    content: String,
    timestamp: String,
    #[serde(default)]
    author: DiscordUser,
    #[serde(default)]
    channel_id: String,
    #[serde(default)]
    guild_id: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Default)]
struct DiscordUser {
    id: String,
    username: String,
    #[serde(default)]
    bot: Option<bool>,
}

/// Polls Discord for new messages using the REST API.
/// Discord uses a different polling model than Telegram - we poll each configured channel
/// and fetch recent messages, tracking the last seen message ID to avoid duplicates.
pub fn run_discord_poller(_app: &AppHandle, db_path: &Path, channel_id: &str, company_id: &str, bot_token: &str) {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .expect("Failed to create HTTP client");

    let base_url = "https://discord.com/api/v10";

    // Track the last message ID we've processed for this channel
    let last_message_id = Arc::new(std::sync::Mutex::new(None));
    let running = Arc::new(AtomicBool::new(true));

    info!("Discord poller started for channel {} (company: {})", channel_id, company_id);

    // Main polling loop with configurable interval
    while running.load(Ordering::SeqCst) {
        poll_once(&client, &base_url, channel_id, company_id, db_path, &last_message_id, bot_token);

        if !running.load(Ordering::SeqCst) {
            info!("Discord poller stopping for channel {}", channel_id);
            break;
        }

        // Discord rate limits, so we poll less frequently than Telegram
        std::thread::sleep(Duration::from_secs(5));
    }
}

fn poll_once(
    client: &reqwest::blocking::Client,
    base_url: &str,
    channel_id: &str,
    company_id: &str,
    db_path: &Path,
    last_message_id: &Arc<std::sync::Mutex<Option<String>>>,
    bot_token: &str,
) {
    let url = format!("{}/channels/{}/messages", base_url, channel_id);

    let request = client
        .get(&url)
        .header("Authorization", format!("Bot {}", bot_token))
        .header("Content-Type", "application/json");

    match request.send() {
        Ok(response) => {
            if !response.status().is_success() {
                error!("Discord API error: {}", response.status());
                return;
            }

            match response.json::<Vec<DiscordMessage>>() {
                Ok(messages) => {
                    if messages.is_empty() {
                        debug!("Discord: No new messages");
                        return;
                    }

                    // Messages come in reverse order (newest first)
                    // We want to process oldest first
                    let mut sorted_messages = messages;
                    sorted_messages.reverse();

                    let mut last_id_guard = last_message_id.lock().unwrap();
                    let mut new_last_id = last_id_guard.clone();

                    for msg in sorted_messages {
                        // Skip messages from bots (unless explicitly handling bot-to-bot)
                        if msg.author.bot.unwrap_or(false) {
                            continue;
                        }

                        // Check if we've already processed this message
                        if let Some(ref last_id) = *last_id_guard {
                            if msg.id <= *last_id {
                                continue;
                            }
                        }

                        // Update the last processed ID
                        if new_last_id.is_none() || msg.id > *new_last_id.as_ref().unwrap() {
                            new_last_id = Some(msg.id.clone());
                        }

                        // Insert into inbox_messages
                        if let Err(e) = insert_inbox_message(
                            db_path,
                            channel_id,
                            company_id,
                            &msg.id,
                            &msg.author.id,
                            Some(&msg.author.username),
                            &msg.content,
                            &serde_json::to_string(&msg).unwrap_or_default(),
                        ) {
                            error!("Failed to insert Discord message: {}", e);
                        } else {
                            info!("Inserted Discord message from {}: {}",
                                msg.author.username,
                                if msg.content.len() > 50 {
                                    format!("{}...", &msg.content[..50])
                                } else {
                                    msg.content.clone()
                                }
                            );
                        }
                    }

                    // Update the last message ID
                    if let Some(new_id) = new_last_id {
                        *last_id_guard = Some(new_id);
                    }
                }
                Err(e) => {
                    error!("Failed to parse Discord response: {}", e);
                }
            }
        }
        Err(e) => {
            error!("Discord API request failed: {}", e);
        }
    }
}

fn insert_inbox_message(
    db_path: &Path,
    channel_id: &str,
    company_id: &str,
    message_id: &str,
    sender_id: &str,
    sender_name: Option<&str>,
    content: &str,
    raw_payload: &str,
) -> Result<(), String> {
    let conn = Connection::open(db_path)
        .map_err(|e| format!("Failed to open database: {}", e))?;

    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    // Check if this message_id already exists for this channel (dedup)
    let exists: bool = conn.query_row(
        "SELECT 1 FROM inbox_messages WHERE channel_id = ? AND message_id = ?",
        [channel_id, message_id],
        |_| Ok(true),
    ).unwrap_or(false);

    if exists {
        return Ok(()); // Already processed this message
    }

    conn.execute(
        "INSERT INTO inbox_messages (id, company_id, channel_id, session_id, message_id, sender_id, sender_name, content, raw_payload, is_processed, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, ?)",
        rusqlite::params![id, company_id, channel_id, message_id, sender_id, sender_name, content, raw_payload, now],
    ).map_err(|e| format!("Failed to insert inbox message: {}", e))?;

    // Wake up secretary for the company to handle this message
    wakeup_secretary_for_message(&conn, company_id, &id, channel_id, sender_name, content)?;

    Ok(())
}

/// Wake up the secretary agent for messenger_message event
fn wakeup_secretary_for_message(
    conn: &Connection,
    company_id: &str,
    inbox_message_id: &str,
    channel_id: &str,
    sender_name: Option<&str>,
    content: &str,
) -> Result<(), String> {
    // Find secretary for the company
    let secretary_id: Option<String> = conn.query_row(
        "SELECT id FROM agents WHERE company_id = ? AND role = 'secretary' LIMIT 1",
        [company_id],
        |row| row.get(0),
    ).ok();

    if let Some(secretary_id) = secretary_id {
        let payload = serde_json::json!({
            "inbox_message_id": inbox_message_id,
            "channel_id": channel_id,
            "sender_name": sender_name,
            "content": content,
            "source": "messenger_message"
        }).to_string();

        let request_id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().to_rfc3339();

        conn.execute(
            "INSERT INTO agent_wakeup_requests (id, company_id, agent_id, source, trigger_detail, reason, payload, status, requested_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?)",
            rusqlite::params![
                request_id,
                company_id,
                secretary_id,
                "messenger_message",
                format!("Message from {}", sender_name.unwrap_or("unknown")),
                Some("Incoming messenger message - generate response".to_string()),
                payload,
                now
            ],
        ).map_err(|e| format!("Failed to insert wakeup request: {}", e))?;
    }
    Ok(())
}

/// Stop the Discord poller (can be called to gracefully shut down)
pub fn stop_discord_poller(running: &AtomicBool) {
    running.store(false, Ordering::SeqCst);
}

/// Send a message to a Discord channel using the bot token
pub fn send_message(bot_token: &str, channel_id: &str, message: &str) -> Result<(), String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let base_url = "https://discord.com/api/v10";
    let url = format!("{}/channels/{}/messages", base_url, channel_id);

    #[derive(Serialize)]
    struct DiscordSendMessage {
        content: String,
    }

    let response = client
        .post(&url)
        .header("Authorization", format!("Bot {}", bot_token))
        .header("Content-Type", "application/json")
        .json(&DiscordSendMessage {
            content: message.to_string(),
        })
        .send()
        .map_err(|e| format!("Failed to send Discord message: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().unwrap_or_default();
        return Err(format!("Discord API error {}: {}", status, body));
    }

    Ok(())
}
