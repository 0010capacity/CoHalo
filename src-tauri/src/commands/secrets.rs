use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{CompanySecret, CompanySecretVersion, SecretWithMaskedValue};
use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use rand::Rng;

/// Encryption key stored in memory (for single-user desktop app)
/// In production, this would be derived from a master password or stored in macOS Keychain
static ENCRYPTION_KEY: once_cell::sync::Lazy<[u8; 32]> =
    once_cell::sync::Lazy::new(|| {
        // Derive a key from a fixed seed for now
        // In production, use macOS Keychain or a user-provided master password
        let seed = b"paperclip-secret-key-v1-32bytes!!";
        let mut key = [0u8; 32];
        key.copy_from_slice(seed);
        key
    });

fn encrypt_value(value: &str) -> Result<(Vec<u8>, Vec<u8>, Vec<u8>)> {
    let cipher = Aes256Gcm::new_from_slice(&*ENCRYPTION_KEY)
        .map_err(|e| AppError::Internal(format!("Failed to create cipher: {}", e)))?;

    let mut nonce_bytes = [0u8; 12];
    rand::thread_rng().fill(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, value.as_bytes())
        .map_err(|e| AppError::Internal(format!("Encryption failed: {}", e)))?;

    // GCM authentication tag is appended to ciphertext
    let tag = ciphertext[ciphertext.len() - 16..].to_vec();
    let encrypted = ciphertext[..ciphertext.len() - 16].to_vec();

    Ok((encrypted, nonce_bytes.to_vec(), tag))
}

fn decrypt_value(encrypted: &[u8], nonce_bytes: &[u8], tag: &[u8]) -> Result<String> {
    let cipher = Aes256Gcm::new_from_slice(&*ENCRYPTION_KEY)
        .map_err(|e| AppError::Internal(format!("Failed to create cipher: {}", e)))?;

    let nonce = Nonce::from_slice(nonce_bytes);

    // GCM appends tag to ciphertext
    let mut ciphertext_with_tag = encrypted.to_vec();
    ciphertext_with_tag.extend_from_slice(tag);

    let plaintext = cipher
        .decrypt(nonce, ciphertext_with_tag.as_ref())
        .map_err(|e| AppError::Internal(format!("Decryption failed: {}", e)))?;

    String::from_utf8(plaintext)
        .map_err(|e| AppError::Internal(format!("Invalid UTF-8 in decrypted value: {}", e)))
}

fn mask_value(value: &str) -> String {
    if value.len() <= 4 {
        "*".repeat(value.len())
    } else {
        format!("{}{}", &value[..2], "*".repeat(value.len() - 4))
    }
}

fn fetch_secret(conn: &rusqlite::Connection, id: &str) -> Result<CompanySecret> {
    let secret = conn.query_row(
        "SELECT * FROM company_secrets WHERE id = ?",
        [&id],
        |row| CompanySecret::from_row(row),
    ).map_err(|_| AppError::NotFound(format!("Secret not found: {}", id)))?;
    Ok(secret)
}

#[derive(Debug, serde::Deserialize)]
pub struct CreateSecretInput {
    pub company_id: String,
    pub key: String,
    pub value: String,
    pub description: Option<String>,
    pub external_ref: Option<String>,
    pub created_by_agent_id: Option<String>,
    pub created_by_user_id: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
pub struct UpdateSecretInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub external_ref: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
pub struct RotateSecretInput {
    pub value: String,
    pub external_ref: Option<String>,
}

#[tauri::command]
pub async fn list_secrets(
    db: State<'_, Database>,
    company_id: String,
) -> Result<Vec<SecretWithMaskedValue>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT * FROM company_secrets WHERE company_id = ? ORDER BY key ASC"
    )?;

    let secrets: Vec<CompanySecret> = stmt.query_map([&company_id], |row| {
        CompanySecret::from_row(row)
    })?
    .collect::<std::result::Result<Vec<_>, _>>()?;

    let mut result = Vec::new();
    for secret in secrets {
        // Get the encrypted value for the latest version to show masked
        let masked = conn.query_row(
            "SELECT value_encrypted, value_iv, value_tag FROM company_secret_versions
             WHERE company_secret_id = ? AND version = ?",
            rusqlite::params![secret.id, secret.latest_version],
            |row| {
                let encrypted: Vec<u8> = row.get(0)?;
                let iv: Vec<u8> = row.get(1)?;
                let tag: Vec<u8> = row.get(2)?;
                Ok((encrypted, iv, tag))
            },
        );

        let masked_value = match masked {
            Ok((enc, iv, tag)) => {
                match decrypt_value(&enc, &iv, &tag) {
                    Ok(val) => mask_value(&val),
                    Err(_) => "***".to_string(),
                }
            }
            Err(_) => "***".to_string(),
        };

        result.push(SecretWithMaskedValue {
            secret,
            masked_value,
        });
    }

    Ok(result)
}

#[tauri::command]
pub async fn get_secret(
    db: State<'_, Database>,
    id: String,
) -> Result<SecretWithMaskedValue> {
    let conn = db.get_connection()?;
    let secret = fetch_secret(&conn, &id)?;

    // Get the encrypted value for the latest version
    let (encrypted, iv, tag) = conn.query_row(
        "SELECT value_encrypted, value_iv, value_tag FROM company_secret_versions
         WHERE company_secret_id = ? AND version = ?",
        rusqlite::params![secret.id, secret.latest_version],
        |row| Ok((row.get::<_, Vec<u8>>(0)?, row.get::<_, Vec<u8>>(1)?, row.get::<_, Vec<u8>>(2)?)),
    ).map_err(|_| AppError::NotFound(format!("Secret value not found for: {}", id)))?;

    let masked_value = mask_value(&decrypt_value(&encrypted, &iv, &tag)?);

    Ok(SecretWithMaskedValue {
        secret,
        masked_value,
    })
}

#[tauri::command]
pub async fn get_secret_value(
    db: State<'_, Database>,
    id: String,
) -> Result<String> {
    let conn = db.get_connection()?;
    let secret = fetch_secret(&conn, &id)?;

    // Get the encrypted value for the latest version
    let (encrypted, iv, tag) = conn.query_row(
        "SELECT value_encrypted, value_iv, value_tag FROM company_secret_versions
         WHERE company_secret_id = ? AND version = ?",
        rusqlite::params![secret.id, secret.latest_version],
        |row| Ok((row.get::<_, Vec<u8>>(0)?, row.get::<_, Vec<u8>>(1)?, row.get::<_, Vec<u8>>(2)?)),
    ).map_err(|_| AppError::NotFound(format!("Secret value not found for: {}", id)))?;

    decrypt_value(&encrypted, &iv, &tag)
}

#[tauri::command]
pub async fn create_secret(
    db: State<'_, Database>,
    input: CreateSecretInput,
) -> Result<CompanySecret> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    // Encrypt the value
    let (value_encrypted, value_iv, value_tag) = encrypt_value(&input.value)?;

    // Insert the secret record
    conn.execute(
        "INSERT INTO company_secrets (id, company_id, key, provider, description, external_ref,
         latest_version, created_by_agent_id, created_by_user_id, created_at, updated_at)
         VALUES (?, ?, ?, 'local_encrypted', ?, ?, 1, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.key,
            input.description,
            input.external_ref,
            input.created_by_agent_id,
            input.created_by_user_id,
            now,
            now,
        ],
    )?;

    // Insert the first version
    let version_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO company_secret_versions (id, company_secret_id, version, value_encrypted, value_iv, value_tag, created_at)
         VALUES (?, ?, 1, ?, ?, ?, ?)",
        rusqlite::params![
            version_id,
            id,
            value_encrypted,
            value_iv,
            value_tag,
            now,
        ],
    )?;

    fetch_secret(&conn, &id)
}

#[tauri::command]
pub async fn update_secret(
    db: State<'_, Database>,
    id: String,
    input: UpdateSecretInput,
) -> Result<CompanySecret> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(name) = &input.name {
        updates.push("key = ?");
        params.push(Box::new(name.clone()));
    }
    if let Some(description) = &input.description {
        updates.push("description = ?");
        params.push(Box::new(description.clone()));
    }
    if let Some(external_ref) = &input.external_ref {
        updates.push("external_ref = ?");
        params.push(Box::new(external_ref.clone()));
    }

    params.push(Box::new(id.clone()));

    let sql = format!(
        "UPDATE company_secrets SET {} WHERE id = ?",
        updates.join(", ")
    );

    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_secret(&conn, &id)
}

#[tauri::command]
pub async fn rotate_secret(
    db: State<'_, Database>,
    id: String,
    input: RotateSecretInput,
) -> Result<CompanySecret> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Get current secret
    let secret = fetch_secret(&conn, &id)?;
    let new_version = secret.latest_version + 1;

    // Encrypt the new value
    let (value_encrypted, value_iv, value_tag) = encrypt_value(&input.value)?;

    // Insert the new version
    let version_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO company_secret_versions (id, company_secret_id, version, value_encrypted, value_iv, value_tag, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            version_id,
            id,
            new_version,
            value_encrypted,
            value_iv,
            value_tag,
            now,
        ],
    )?;

    // Update the secret record
    conn.execute(
        "UPDATE company_secrets SET latest_version = ?, rotated_at = ?, external_ref = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![
            new_version,
            now,
            input.external_ref,
            now,
            id,
        ],
    )?;

    fetch_secret(&conn, &id)
}

#[tauri::command]
pub async fn delete_secret(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    // Foreign key cascades will handle version records
    conn.execute("DELETE FROM company_secrets WHERE id = ?", [&id])?;
    Ok(())
}

#[tauri::command]
pub async fn list_secret_versions(
    db: State<'_, Database>,
    id: String,
) -> Result<Vec<CompanySecretVersion>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT * FROM company_secret_versions WHERE company_secret_id = ? ORDER BY version DESC"
    )?;

    let versions = stmt.query_map([&id], |row| {
        CompanySecretVersion::from_row(row)
    })?
    .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(versions)
}
