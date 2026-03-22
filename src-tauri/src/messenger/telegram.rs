use log::{info, error, debug};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use uuid::Uuid;

// Telegram API types
#[derive(Debug, Deserialize, Serialize)]
struct TelegramUpdate {
    update_id: i64,
    message: Option<TelegramMessage>,
    #[serde(default)]
    edited_message: Option<TelegramMessage>,
}

#[derive(Debug, Deserialize, Serialize)]
struct TelegramMessage {
    message_id: i64,
    from: Option<TelegramUser>,
    chat: TelegramChat,
    text: Option<String>,
    #[serde(default)]
    entities: Vec<TelegramMessageEntity>,
}

#[derive(Debug, Deserialize, Serialize)]
struct TelegramUser {
    id: i64,
    is_bot: bool,
    first_name: String,
    #[serde(default)]
    last_name: Option<String>,
    #[serde(default)]
    username: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
struct TelegramChat {
    id: i64,
    #[serde(rename = "type")]
    chat_type: String,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    first_name: Option<String>,
    #[serde(default)]
    last_name: Option<String>,
    #[serde(default)]
    username: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
struct TelegramMessageEntity {
    #[serde(rename = "type")]
    entity_type: String,
    offset: i64,
    length: i64,
}

#[derive(Debug, Serialize)]
struct TelegramGetUpdatesRequest {
    offset: i64,
    limit: i64,
    timeout: i64,
}

/// Polls Telegram for new updates and inserts them into the inbox_messages table.
pub fn run_telegram_poller(_app: &AppHandle, db_path: &Path, channel_id: &str, company_id: &str, bot_token: &str) {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .expect("Failed to create HTTP client");

    let base_url = format!("https://api.telegram.org/bot{}", bot_token);

    // Track offset to avoid processing the same updates twice
    let offset = Arc::new(AtomicI64::new(0));
    let running = Arc::new(AtomicBool::new(true));

    info!("Telegram poller started for channel {} (company: {})", channel_id, company_id);

    // Inner function to handle polling loop
    fn poll_loop(
        client: &reqwest::blocking::Client,
        base_url: &str,
        channel_id: &str,
        company_id: &str,
        db_path: &Path,
        offset: &AtomicI64,
        _running: &AtomicBool,
    ) {
        let request = TelegramGetUpdatesRequest {
            offset: offset.load(Ordering::SeqCst),
            limit: 100,
            timeout: 25, // Long polling timeout
        };

        let url = format!("{}/getUpdates", base_url);

        match client.post(&url).json(&request).send() {
            Ok(response) => {
                match response.json::<Vec<TelegramUpdate>>() {
                    Ok(updates) => {
                        if updates.is_empty() {
                            debug!("Telegram: No new updates");
                            return;
                        }

                        // Process each update
                        for update in updates {
                            // Update offset to next update_id + 1 (Telegram requires this)
                            let new_offset = update.update_id + 1;
                            offset.store(new_offset, Ordering::SeqCst);

                            // Handle message (either new or edited)
                            let message = update.message.or(update.edited_message);

                            if let Some(msg) = message {
                                // Skip messages from bots (unless they have specific handling)
                                if msg.from.as_ref().map(|u| u.is_bot).unwrap_or(false) {
                                    continue;
                                }

                                // Build sender name
                                let sender_name = msg.from.as_ref().map(|u| {
                                    if let Some(ref username) = u.username {
                                        username.clone()
                                    } else {
                                        format!("{} {}", u.first_name, u.last_name.clone().unwrap_or_default())
                                    }
                                });

                                // Extract text content - handle /bot commands
                                let content = msg.text.clone().unwrap_or_else(|| {
                                    // For non-text messages, try to extract useful info
                                    if msg.entities.iter().any(|e| e.entity_type == "bot_command") {
                                        format!("/{} command", msg.chat.title.as_deref().unwrap_or("unknown"))
                                    } else {
                                        "".to_string()
                                    }
                                });

                                // Skip empty messages
                                if content.trim().is_empty() {
                                    continue;
                                }

                                // Insert into inbox_messages
                                if let Err(e) = insert_inbox_message(
                                    db_path,
                                    channel_id,
                                    company_id,
                                    &msg.message_id.to_string(),
                                    &msg.from.as_ref().map(|u| u.id.to_string()).unwrap_or_default(),
                                    sender_name.as_deref(),
                                    &content,
                                    &serde_json::to_string(&msg).unwrap_or_default(),
                                ) {
                                    error!("Failed to insert Telegram message: {}", e);
                                } else {
                                    info!("Inserted Telegram message from {}: {}",
                                        sender_name.as_deref().unwrap_or("unknown"),
                                        if content.len() > 50 { format!("{}...", &content[..50]) } else { content.clone() }
                                    );
                                }
                            }
                        }
                    }
                    Err(e) => {
                        error!("Failed to parse Telegram response: {}", e);
                    }
                }
            }
            Err(e) => {
                error!("Telegram API request failed: {}", e);
            }
        }
    }

    // Main polling loop
    loop {
        if !running.load(Ordering::SeqCst) {
            info!("Telegram poller stopping for channel {}", channel_id);
            break;
        }

        poll_loop(&client, &base_url, channel_id, company_id, db_path, &offset, &running);

        // Sleep between polls (short sleep since we use long polling)
        std::thread::sleep(Duration::from_secs(1));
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

/// Stop the Telegram poller (can be called to gracefully shut down)
pub fn stop_telegram_poller(running: &AtomicBool) {
    running.store(false, Ordering::SeqCst);
}

/// Send a message to a Telegram chat
pub fn send_message(bot_token: &str, chat_id: i64, message: &str) -> Result<(), String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let base_url = format!("https://api.telegram.org/bot{}", bot_token);

    #[derive(Serialize)]
    struct TelegramSendMessage {
        chat_id: i64,
        text: String,
    }

    let url = format!("{}/sendMessage", base_url);

    let response = client
        .post(&url)
        .json(&TelegramSendMessage {
            chat_id,
            text: message.to_string(),
        })
        .send()
        .map_err(|e| format!("Failed to send Telegram message: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().unwrap_or_default();
        return Err(format!("Telegram API error {}: {}", status, body));
    }

    Ok(())
}
