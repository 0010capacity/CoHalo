use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::CompanyDocument;

#[derive(serde::Deserialize)]
pub struct CreateDocument {
    pub company_id: String,
    pub title: String,
    pub slug: Option<String>,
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
pub async fn create_document(db: State<'_, Database>, input: CreateDocument) -> Result<CompanyDocument> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO company_documents (id, company_id, title, slug, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.title, input.slug, now, now],
    )?;

    let doc = conn.query_row(
        "SELECT * FROM company_documents WHERE id = ?",
        [&id],
        |row| CompanyDocument::from_row(row)
    )?;

    Ok(doc)
}
