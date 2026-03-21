use tauri::State;
use uuid::Uuid;
use chrono::{Utc, Datelike};
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{QuotaWindow, QuotaCheckResult};

#[derive(serde::Deserialize)]
pub struct CreateQuotaWindow {
    pub company_id: String,
    pub agent_id: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub window_type: Option<String>,
    pub window_days: Option<i32>,
    pub limit_cents: Option<i32>,
    pub limit_tokens: Option<i32>,
}

#[derive(serde::Deserialize)]
pub struct UpdateQuotaWindow {
    pub window_type: Option<String>,
    pub window_days: Option<i32>,
    pub limit_cents: Option<i32>,
    pub limit_tokens: Option<i32>,
}

/// Get quota windows for a company
#[tauri::command]
pub async fn get_quota_windows(
    db: State<'_, Database>,
    company_id: String,
    agent_id: Option<String>,
) -> Result<Vec<QuotaWindow>> {
    let conn = db.get_connection()?;

    let mut sql = String::from("SELECT * FROM quota_windows WHERE company_id = ?");
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(company_id.clone())];

    if let Some(ref aid) = agent_id {
        sql.push_str(" AND agent_id = ?");
        params.push(Box::new(aid.clone()));
    }

    sql.push_str(" ORDER BY created_at DESC");

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql)?;
    let windows = stmt.query_map(param_refs.as_slice(), |row| QuotaWindow::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(windows)
}

/// Create a new quota window
#[tauri::command]
pub async fn create_quota_window(
    db: State<'_, Database>,
    input: CreateQuotaWindow,
) -> Result<QuotaWindow> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now();
    let now_str = now.to_rfc3339();

    let window_type = input.window_type.unwrap_or_else(|| "daily".to_string());
    let window_days = input.window_days.unwrap_or(1);
    let limit_cents = input.limit_cents.unwrap_or(0);

    // Calculate window start and end based on window_type
    let (window_start, window_end) = match window_type.as_str() {
        "daily" => {
            let start = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
            let end = start + chrono::Duration::days(1);
            (start.and_utc(), end.and_utc())
        }
        "weekly" => {
            let start = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
            let days_since_monday = start.weekday().num_days_from_monday() as i64;
            let monday = start - chrono::Duration::days(days_since_monday);
            let end = monday + chrono::Duration::days(7);
            (monday.and_utc(), end.and_utc())
        }
        "monthly" => {
            let start = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
            let end = if start.month() == 12 {
                chrono::NaiveDate::from_ymd_opt(start.year() + 1, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap()
            } else {
                chrono::NaiveDate::from_ymd_opt(start.year(), start.month() + 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap()
            };
            (start.and_utc(), end.and_utc())
        }
        "rolling" => {
            let start = now - chrono::Duration::days(window_days as i64);
            let end = now + chrono::Duration::days(window_days as i64);
            (start, end)
        }
        _ => (now, now + chrono::Duration::days(1)),
    };

    conn.execute(
        "INSERT INTO quota_windows (id, company_id, agent_id, provider, model, window_type, window_days, window_start, window_end, limit_cents, limit_tokens, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.agent_id,
            input.provider,
            input.model,
            window_type,
            window_days,
            window_start.to_rfc3339(),
            window_end.to_rfc3339(),
            limit_cents,
            input.limit_tokens,
            now_str,
            now_str,
        ],
    )?;

    let mut stmt = conn.prepare("SELECT * FROM quota_windows WHERE id = ?")?;
    stmt.query_row([&id], |row| QuotaWindow::from_row(row))
        .map_err(AppError::from)
}

/// Update a quota window
#[tauri::command]
pub async fn update_quota_window(
    db: State<'_, Database>,
    id: String,
    input: UpdateQuotaWindow,
) -> Result<QuotaWindow> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(now.clone())];

    if let Some(ref wt) = input.window_type {
        updates.push("window_type = ?".to_string());
        params.push(Box::new(wt.clone()));
    }
    if let Some(wd) = input.window_days {
        updates.push("window_days = ?".to_string());
        params.push(Box::new(wd));
    }
    if let Some(lc) = input.limit_cents {
        updates.push("limit_cents = ?".to_string());
        params.push(Box::new(lc));
    }
    if let Some(lt) = input.limit_tokens {
        updates.push("limit_tokens = ?".to_string());
        params.push(Box::new(lt));
    }

    params.push(Box::new(id.clone()));
    let sql = format!("UPDATE quota_windows SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    let mut stmt = conn.prepare("SELECT * FROM quota_windows WHERE id = ?")?;
    stmt.query_row([&id], |row| QuotaWindow::from_row(row))
        .map_err(AppError::from)
}

/// Delete a quota window
#[tauri::command]
pub async fn delete_quota_window(
    db: State<'_, Database>,
    id: String,
) -> Result<bool> {
    let conn = db.get_connection()?;
    let rows = conn.execute("DELETE FROM quota_windows WHERE id = ?", [&id])?;
    Ok(rows > 0)
}

/// Check quota limits for a company/agent
#[tauri::command]
pub async fn check_quota_limit(
    db: State<'_, Database>,
    company_id: String,
    agent_id: Option<String>,
    provider: Option<String>,
    model: Option<String>,
) -> Result<QuotaCheckResult> {
    let conn = db.get_connection()?;
    let now = Utc::now();

    // Find the applicable quota window
    let mut sql = String::from(
        "SELECT * FROM quota_windows WHERE company_id = ? AND window_start <= ? AND window_end > ?"
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![
        Box::new(company_id.clone()),
        Box::new(now.to_rfc3339()),
        Box::new(now.to_rfc3339()),
    ];

    if let Some(ref aid) = agent_id {
        sql.push_str(" AND (agent_id = ? OR agent_id IS NULL)");
        params.push(Box::new(aid.clone()));
    } else {
        sql.push_str(" AND agent_id IS NULL");
    }

    if let Some(ref prov) = provider {
        sql.push_str(" AND (provider = ? OR provider IS NULL)");
        params.push(Box::new(prov.clone()));
    }

    if let Some(ref m) = model {
        sql.push_str(" AND (model = ? OR model IS NULL)");
        params.push(Box::new(m.clone()));
    }

    sql.push_str(" ORDER BY agent_id NULLS LAST, provider NULLS LAST, model NULLS LAST LIMIT 1");

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql)?;

    let window_result: Option<QuotaWindow> = stmt.query_row(param_refs.as_slice(), |row| QuotaWindow::from_row(row)).ok();

    if let Some(window) = window_result {
        // Calculate current spend within the window
        let current_spend: i32 = conn.query_row(
            "SELECT COALESCE(SUM(cost_cents), 0) FROM cost_events
             WHERE company_id = ? AND created_at >= ? AND created_at < ?",
            rusqlite::params![company_id, window.window_start.to_rfc3339(), window.window_end.to_rfc3339()],
            |row| row.get(0),
        ).unwrap_or(0);

        let current_tokens: Option<i32> = if window.limit_tokens.is_some() {
            Some(conn.query_row(
                "SELECT COALESCE(SUM(input_tokens + output_tokens), 0) FROM cost_events
                 WHERE company_id = ? AND created_at >= ? AND created_at < ?",
                rusqlite::params![company_id, window.window_start.to_rfc3339(), window.window_end.to_rfc3339()],
                |row| row.get(0),
            ).unwrap_or(0))
        } else {
            None
        };

        let within_limit = current_spend < window.limit_cents
            && current_tokens.map(|t| t < window.limit_tokens.unwrap_or(i32::MAX)).unwrap_or(true);

        Ok(QuotaCheckResult {
            within_limit,
            current_spend_cents: current_spend,
            limit_cents: window.limit_cents,
            current_tokens,
            limit_tokens: window.limit_tokens,
            window_start: window.window_start.to_rfc3339(),
            window_end: window.window_end.to_rfc3339(),
        })
    } else {
        // No quota window found - no limits apply
        Ok(QuotaCheckResult {
            within_limit: true,
            current_spend_cents: 0,
            limit_cents: 0,
            current_tokens: None,
            limit_tokens: None,
            window_start: now.to_rfc3339(),
            window_end: now.to_rfc3339(),
        })
    }
}
