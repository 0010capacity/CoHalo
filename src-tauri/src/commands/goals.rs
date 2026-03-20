use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::Goal;

#[derive(serde::Deserialize)]
pub struct CreateGoal {
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub target_date: Option<String>,
}

#[tauri::command]
pub async fn get_goals(db: State<'_, Database>, company_id: String) -> Result<Vec<Goal>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM goals WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let goals = stmt.query_map([&company_id], |row| Goal::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(goals)
}

#[tauri::command]
pub async fn create_goal(db: State<'_, Database>, input: CreateGoal) -> Result<Goal> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO goals (id, company_id, name, description, target_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.name, input.description, input.target_date, now, now],
    )?;

    let goal = conn.query_row(
        "SELECT * FROM goals WHERE id = ?",
        [&id],
        |row| Goal::from_row(row)
    )?;

    Ok(goal)
}
