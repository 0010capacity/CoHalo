use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessengerChannel {
    pub id: String,
    pub company_id: String,
    pub channel_type: String,
    pub is_enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

impl MessengerChannel {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(MessengerChannel {
            id: row.get(0)?,
            company_id: row.get(1)?,
            channel_type: row.get(2)?,
            is_enabled: row.get::<_, i32>(3)? != 0,
            created_at: row.get(4)?,
            updated_at: row.get(5)?,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessengerSession {
    pub id: String,
    pub channel_id: String,
    pub chat_id: String,
    pub session_type: String,
    pub session_key: String,
    pub agent_id: Option<String>,
    pub title: Option<String>,
    pub is_active: bool,
    pub last_message_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl MessengerSession {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(MessengerSession {
            id: row.get(0)?,
            channel_id: row.get(1)?,
            chat_id: row.get(2)?,
            session_type: row.get(3)?,
            session_key: row.get(4)?,
            agent_id: row.get(5)?,
            title: row.get(6)?,
            is_active: row.get::<_, i32>(7)? != 0,
            last_message_at: row.get(8)?,
            created_at: row.get(9)?,
            updated_at: row.get(10)?,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InboxMessage {
    pub id: String,
    pub company_id: String,
    pub channel_id: String,
    pub session_id: Option<String>,
    pub message_id: String,
    pub sender_id: String,
    pub sender_name: Option<String>,
    pub content: String,
    pub is_processed: bool,
    pub processed_at: Option<String>,
    pub created_at: String,
}

impl InboxMessage {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(InboxMessage {
            id: row.get(0)?,
            company_id: row.get(1)?,
            channel_id: row.get(2)?,
            session_id: row.get(3)?,
            message_id: row.get(4)?,
            sender_id: row.get(5)?,
            sender_name: row.get(6)?,
            content: row.get(7)?,
            is_processed: row.get::<_, i32>(8)? != 0,
            processed_at: row.get(9)?,
            created_at: row.get(10)?,
        })
    }
}
