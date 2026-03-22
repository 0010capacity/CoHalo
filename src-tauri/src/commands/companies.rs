use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::{Company, CreateCompany, UpdateCompany};

/// Auto-create a secretary agent for a newly created company
fn create_secretary_agent(conn: &rusqlite::Connection, company_id: &str) -> Result<()> {
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let metadata = serde_json::json!({
        "secretary": {
            "tone": "friendly",
            "language": "ko"
        }
    }).to_string();

    conn.execute(
        "INSERT INTO agents (id, company_id, name, role, title, icon, adapter_type, adapter_config, runtime_config, permissions, metadata, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            company_id,
            "Loki",
            "secretary",
            "Company Secretary",
            "📋",
            "process",
            "{}",
            "{}",
            "{}",
            metadata,
            now,
            now
        ],
    )?;
    Ok(())
}

fn fetch_company(conn: &rusqlite::Connection, id: &str) -> Result<Company> {
    let mut stmt = conn.prepare("SELECT * FROM companies WHERE id = ?")?;
    let company = stmt.query_row([&id], |row| Company::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Company not found: {}", id)))?;
    Ok(company)
}

#[tauri::command]
pub async fn get_companies(db: State<'_, Database>) -> Result<Vec<Company>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM companies ORDER BY created_at DESC"
    )?;

    let companies = stmt.query_map([], |row| Company::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(companies)
}

#[tauri::command]
pub async fn get_company(db: State<'_, Database>, id: String) -> Result<Company> {
    let conn = db.get_connection()?;
    fetch_company(&conn, &id)
}

#[tauri::command]
pub async fn create_company(db: State<'_, Database>, input: CreateCompany) -> Result<Company> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let issue_prefix = input.issue_prefix.unwrap_or_else(|| "PAP".to_string());
    let template_key = input.template_key.unwrap_or_else(|| "balanced_startup".to_string());

    conn.execute(
        "INSERT INTO companies (id, name, description, issue_prefix, template_key, workspace_path, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.name,
            input.description,
            issue_prefix,
            template_key,
            input.workspace_path,
            now,
            now
        ],
    )?;

    // Auto-create secretary agent for the new company
    create_secretary_agent(&conn, &id)?;

    fetch_company(&conn, &id)
}

#[tauri::command]
pub async fn update_company(db: State<'_, Database>, id: String, input: UpdateCompany) -> Result<Company> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Build dynamic update query
    let mut updates = vec!["updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(name) = &input.name {
        updates.push("name = ?");
        params.push(Box::new(name.clone()));
    }
    if let Some(description) = &input.description {
        updates.push("description = ?");
        params.push(Box::new(description.clone()));
    }
    if let Some(status) = &input.status {
        updates.push("status = ?");
        params.push(Box::new(status.clone()));
    }
    if let Some(issue_prefix) = &input.issue_prefix {
        updates.push("issue_prefix = ?");
        params.push(Box::new(issue_prefix.clone()));
    }
    if let Some(budget) = input.budget_monthly_cents {
        updates.push("budget_monthly_cents = ?");
        params.push(Box::new(budget));
    }
    if let Some(github_mode) = &input.github_connection_mode {
        updates.push("github_connection_mode = ?");
        params.push(Box::new(github_mode.clone()));
    }
    if let Some(github_url) = &input.github_repo_url {
        updates.push("github_repo_url = ?");
        params.push(Box::new(github_url.clone()));
    }
    if let Some(github_branch) = &input.github_repo_default_branch {
        updates.push("github_repo_default_branch = ?");
        params.push(Box::new(github_branch.clone()));
    }
    if let Some(brand_color) = &input.brand_color {
        updates.push("brand_color = ?");
        params.push(Box::new(brand_color.clone()));
    }
    if let Some(workspace_path) = &input.workspace_path {
        updates.push("workspace_path = ?");
        params.push(Box::new(workspace_path.clone()));
    }
    if let Some(require_approval) = input.require_board_approval_for_new_agents {
        updates.push("require_board_approval_for_new_agents = ?");
        params.push(Box::new(require_approval));
    }

    params.push(Box::new(id.clone()));

    let sql = format!(
        "UPDATE companies SET {} WHERE id = ?",
        updates.join(", ")
    );

    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_company(&conn, &id)
}

#[tauri::command]
pub async fn delete_company(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM companies WHERE id = ?", [&id])?;
    Ok(())
}

/// Developer-only: Reset all companies and their associated data
#[tauri::command]
pub async fn reset_all_companies(db: State<'_, Database>) -> Result<()> {
    let conn = db.get_connection()?;
    // Delete all companies (cascades to agents, projects, issues, etc. via FK)
    conn.execute("DELETE FROM companies", [])?;
    Ok(())
}
