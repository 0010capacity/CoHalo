use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::CompanyDocument;

#[derive(serde::Deserialize)]
pub struct CreateDocument {
    pub company_id: String,
    pub title: String,
    pub slug: Option<String>,
    pub content: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct UpdateDocument {
    pub title: Option<String>,
    pub slug: Option<String>,
    pub content: Option<String>,
}

fn fetch_document(conn: &rusqlite::Connection, id: &str) -> Result<CompanyDocument> {
    let mut stmt = conn.prepare("SELECT * FROM company_documents WHERE id = ?")?;
    let doc = stmt.query_row([&id], |row| CompanyDocument::from_row(row))
        .map_err(|_| AppError::NotFound(format!("Document not found: {}", id)))?;
    Ok(doc)
}

#[tauri::command]
pub async fn get_documents(db: State<'_, Database>, company_id: String) -> Result<Vec<CompanyDocument>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM company_documents WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let docs = stmt.query_map([&company_id], |row| CompanyDocument::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(docs)
}

#[tauri::command]
pub async fn get_document(db: State<'_, Database>, id: String) -> Result<CompanyDocument> {
    let conn = db.get_connection()?;
    fetch_document(&conn, &id)
}

#[tauri::command]
pub async fn create_document(db: State<'_, Database>, input: CreateDocument) -> Result<CompanyDocument> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO company_documents (id, company_id, title, slug, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.title, input.slug, now, now],
    )?;

    // Create initial version if content provided
    if let Some(content) = &input.content {
        conn.execute(
            "INSERT INTO document_versions (id, document_id, content, version, created_at) VALUES (?, ?, ?, 1, ?)",
            rusqlite::params![Uuid::new_v4().to_string(), id, content, now],
        )?;
    }

    fetch_document(&conn, &id)
}

#[tauri::command]
pub async fn update_document(db: State<'_, Database>, id: String, input: UpdateDocument) -> Result<CompanyDocument> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(title) = &input.title {
        updates.push("title = ?".to_string());
        params.push(Box::new(title.clone()));
    }
    if let Some(slug) = &input.slug {
        updates.push("slug = ?".to_string());
        params.push(Box::new(slug.clone()));
    }

    params.push(Box::new(id.clone()));
    let sql = format!("UPDATE company_documents SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    // Create new version if content provided
    if let Some(content) = &input.content {
        let version: i32 = conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM document_versions WHERE document_id = ?",
            [&id],
            |row| row.get(0),
        )?;

        conn.execute(
            "INSERT INTO document_versions (id, document_id, content, version, created_at) VALUES (?, ?, ?, ?, ?)",
            rusqlite::params![Uuid::new_v4().to_string(), id, content, version + 1, now],
        )?;
    }

    fetch_document(&conn, &id)
}

#[tauri::command]
pub async fn delete_document(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM company_documents WHERE id = ?", [&id])?;
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DocumentVersion {
    pub id: String,
    pub document_id: String,
    pub content: String,
    pub version: i32,
    pub created_at: String,
}

#[tauri::command]
pub async fn get_document_versions(db: State<'_, Database>, document_id: String) -> Result<Vec<DocumentVersion>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, document_id, content, version, created_at FROM document_versions WHERE document_id = ? ORDER BY version DESC"
    )?;

    let versions = stmt.query_map([&document_id], |row| {
        Ok(DocumentVersion {
            id: row.get(0)?,
            document_id: row.get(1)?,
            content: row.get(2)?,
            version: row.get(3)?,
            created_at: row.get(4)?,
        })
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(versions)
}

#[tauri::command]
pub async fn get_document_version(db: State<'_, Database>, document_id: String, version: i32) -> Result<DocumentVersion> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, document_id, content, version, created_at FROM document_versions WHERE document_id = ? AND version = ?"
    )?;

    stmt.query_row(rusqlite::params![document_id, version], |row| {
        Ok(DocumentVersion {
            id: row.get(0)?,
            document_id: row.get(1)?,
            content: row.get(2)?,
            version: row.get(3)?,
            created_at: row.get(4)?,
        })
    }).map_err(|_| AppError::NotFound(format!("Document version not found: {}/{}", document_id, version)))
}

#[tauri::command]
pub async fn restore_document_version(db: State<'_, Database>, document_id: String, version: i32) -> Result<CompanyDocument> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Get the version content
    let content: String = conn.query_row(
        "SELECT content FROM document_versions WHERE document_id = ? AND version = ?",
        rusqlite::params![document_id, version],
        |row| row.get(0),
    ).map_err(|_| AppError::NotFound(format!("Document version not found: {}/{}", document_id, version)))?;

    // Create a new version with the restored content
    let current_version: i32 = conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM document_versions WHERE document_id = ?",
        [&document_id],
        |row| row.get(0),
    )?;

    conn.execute(
        "INSERT INTO document_versions (id, document_id, content, version, created_at) VALUES (?, ?, ?, ?, ?)",
        rusqlite::params![Uuid::new_v4().to_string(), document_id, content, current_version + 1, now],
    )?;

    fetch_document(&conn, &document_id)
}
