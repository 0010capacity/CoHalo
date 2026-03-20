use tauri::State;
use crate::db::Database;
use crate::error::Result;
use crate::models::Skill;

#[tauri::command]
pub async fn get_skills(db: State<'_, Database>) -> Result<Vec<Skill>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM skills WHERE is_enabled = 1 ORDER BY name"
    )?;

    let skills = stmt.query_map([], |row| Skill::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(skills)
}

#[tauri::command]
pub async fn get_skill(db: State<'_, Database>, id: String) -> Result<Skill> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare("SELECT * FROM skills WHERE id = ?")?;

    let skill = stmt.query_row([&id], |row| Skill::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Skill not found: {}", id)))?;

    Ok(skill)
}
