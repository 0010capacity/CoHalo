use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{CostEvent, CostSummary, CostByAgent, CostByProject};
use chrono::Utc;

#[derive(serde::Deserialize)]
pub struct CreateCostEvent {
    pub company_id: String,
    pub agent_id: Option<String>,
    pub heartbeat_run_id: Option<String>,
    pub provider: String,
    pub model: String,
    pub billing_type: Option<String>,
    pub input_tokens: Option<i32>,
    pub output_tokens: Option<i32>,
    pub cache_read_tokens: Option<i32>,
    pub cache_creation_tokens: Option<i32>,
    pub cost_cents: Option<i32>,
    pub currency: Option<String>,
    pub context_window: Option<i32>,
    pub max_output_tokens: Option<i32>,
}

#[derive(serde::Deserialize)]
pub struct ListCostEventsFilter {
    pub company_id: String,
    pub agent_id: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub from_date: Option<String>,
    pub to_date: Option<String>,
    pub limit: Option<i32>,
    pub offset: Option<i32>,
}

/// List cost events with optional filters
#[tauri::command]
pub async fn list_cost_events(
    db: State<'_, Database>,
    filter: ListCostEventsFilter,
) -> Result<Vec<CostEvent>> {
    let conn = db.get_connection()?;

    let mut sql = String::from("SELECT * FROM cost_events WHERE company_id = ?");
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(filter.company_id.clone())];

    if let Some(ref agent_id) = filter.agent_id {
        sql.push_str(" AND agent_id = ?");
        params.push(Box::new(agent_id.clone()));
    }
    if let Some(ref provider) = filter.provider {
        sql.push_str(" AND provider = ?");
        params.push(Box::new(provider.clone()));
    }
    if let Some(ref model) = filter.model {
        sql.push_str(" AND model = ?");
        params.push(Box::new(model.clone()));
    }
    if let Some(ref from_date) = filter.from_date {
        sql.push_str(" AND created_at >= ?");
        params.push(Box::new(from_date.clone()));
    }
    if let Some(ref to_date) = filter.to_date {
        sql.push_str(" AND created_at <= ?");
        params.push(Box::new(to_date.clone()));
    }

    sql.push_str(" ORDER BY created_at DESC");

    if let Some(limit) = filter.limit {
        sql.push_str(&format!(" LIMIT {}", limit));
    } else {
        sql.push_str(" LIMIT 100");
    }
    if let Some(offset) = filter.offset {
        sql.push_str(&format!(" OFFSET {}", offset));
    }

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql)?;
    let events = stmt.query_map(param_refs.as_slice(), |row| CostEvent::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(events)
}

/// Get cost summary for a company
#[tauri::command]
pub async fn get_cost_summary(
    db: State<'_, Database>,
    company_id: String,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<CostSummary> {
    let conn = db.get_connection()?;

    let mut where_clauses = vec!["company_id = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(company_id.clone())];

    if let Some(ref from) = from_date {
        where_clauses.push("created_at >= ?".to_string());
        params.push(Box::new(from.clone()));
    }
    if let Some(ref to) = to_date {
        where_clauses.push("created_at <= ?".to_string());
        params.push(Box::new(to.clone()));
    }

    let where_clause = where_clauses.join(" AND ");
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    // Get total spend
    let spend_cents: i32 = conn.query_row(
        &format!(
            "SELECT COALESCE(SUM(cost_cents), 0) FROM cost_events WHERE {}",
            where_clause
        ),
        param_refs.as_slice(),
        |row| row.get(0),
    ).unwrap_or(0);

    // Get company budget
    let budget_cents: i32 = conn.query_row(
        "SELECT budget_monthly_cents FROM companies WHERE id = ?",
        [&company_id],
        |row| row.get(0),
    ).unwrap_or(0);

    // Calculate utilization
    let utilization_percent = if budget_cents > 0 {
        (spend_cents as f64 / budget_cents as f64) * 100.0
    } else {
        0.0
    };

    Ok(CostSummary {
        company_id,
        spend_cents,
        budget_cents,
        utilization_percent,
    })
}

/// Get cost breakdown by agent
#[tauri::command]
pub async fn get_cost_by_agent(
    db: State<'_, Database>,
    company_id: String,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Vec<CostByAgent>> {
    let conn = db.get_connection()?;

    let mut where_clauses = vec!["ce.company_id = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(company_id.clone())];

    if let Some(ref from) = from_date {
        where_clauses.push("ce.created_at >= ?".to_string());
        params.push(Box::new(from.clone()));
    }
    if let Some(ref to) = to_date {
        where_clauses.push("ce.created_at <= ?".to_string());
        params.push(Box::new(to.clone()));
    }

    let where_clause = where_clauses.join(" AND ");
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&format!(
        "SELECT ce.agent_id, a.name, a.status,
                COALESCE(SUM(ce.cost_cents), 0) as total_cost,
                COALESCE(SUM(ce.input_tokens), 0) as total_input,
                COALESCE(SUM(ce.output_tokens), 0) as total_output,
                COUNT(ce.id) as run_count
         FROM cost_events ce
         LEFT JOIN agents a ON ce.agent_id = a.id
         WHERE {}
         GROUP BY ce.agent_id
         ORDER BY total_cost DESC",
        where_clause
    ))?;

    let agents = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(CostByAgent {
            agent_id: row.get::<_, Option<String>>(0)?.unwrap_or_default(),
            agent_name: row.get(1)?,
            agent_status: row.get(2)?,
            cost_cents: row.get::<_, i32>(3).unwrap_or(0),
            input_tokens: row.get::<_, i32>(4).unwrap_or(0),
            output_tokens: row.get::<_, i32>(5).unwrap_or(0),
            api_run_count: row.get::<_, i32>(6).unwrap_or(0),
            subscription_run_count: 0,
        })
    })?.filter_map(|r| r.ok()).collect();

    Ok(agents)
}

/// Get cost breakdown by provider/model
#[tauri::command]
pub async fn get_cost_by_provider_model(
    db: State<'_, Database>,
    company_id: String,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Vec<crate::models::CostByProvider>> {
    let conn = db.get_connection()?;

    let mut where_clauses = vec!["company_id = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(company_id.clone())];

    if let Some(ref from) = from_date {
        where_clauses.push("created_at >= ?".to_string());
        params.push(Box::new(from.clone()));
    }
    if let Some(ref to) = to_date {
        where_clauses.push("created_at <= ?".to_string());
        params.push(Box::new(to.clone()));
    }

    let where_clause = where_clauses.join(" AND ");
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&format!(
        "SELECT provider, model,
                COALESCE(SUM(cost_cents), 0) as total_cost,
                COALESCE(SUM(input_tokens), 0) as total_input,
                COALESCE(SUM(output_tokens), 0) as total_output,
                COUNT(id) as event_count
         FROM cost_events
         WHERE {}
         GROUP BY provider, model
         ORDER BY total_cost DESC",
        where_clause
    ))?;

    let providers = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(crate::models::CostByProvider {
            provider: row.get(0)?,
            model: row.get::<_, Option<String>>(1)?.unwrap_or_default(),
            cost_cents: row.get::<_, i32>(2).unwrap_or(0),
            input_tokens: row.get::<_, i32>(3).unwrap_or(0),
            output_tokens: row.get::<_, i32>(4).unwrap_or(0),
            event_count: row.get::<_, i32>(5).unwrap_or(0),
        })
    })?.filter_map(|r| r.ok()).collect();

    Ok(providers)
}

/// Get cost breakdown by project
#[tauri::command]
pub async fn get_cost_by_project(
    db: State<'_, Database>,
    company_id: String,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Vec<CostByProject>> {
    let conn = db.get_connection()?;

    let mut where_clauses = vec!["ce.company_id = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(company_id.clone())];

    if let Some(ref from) = from_date {
        where_clauses.push("ce.created_at >= ?".to_string());
        params.push(Box::new(from.clone()));
    }
    if let Some(ref to) = to_date {
        where_clauses.push("ce.created_at <= ?".to_string());
        params.push(Box::new(to.clone()));
    }

    let where_clause = where_clauses.join(" AND ");
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&format!(
        "SELECT i.project_id, p.name,
                COALESCE(SUM(ce.cost_cents), 0) as total_cost,
                COALESCE(SUM(ce.input_tokens), 0) as total_input,
                COALESCE(SUM(ce.output_tokens), 0) as total_output,
                COUNT(ce.id) as event_count
         FROM cost_events ce
         INNER JOIN issues i ON ce.heartbeat_run_id = i.checkout_run_id
         LEFT JOIN projects p ON i.project_id = p.id
         WHERE {}
         GROUP BY i.project_id
         ORDER BY total_cost DESC",
        where_clause
    ))?;

    let projects = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(CostByProject {
            project_id: row.get::<_, Option<String>>(0)?.unwrap_or_default(),
            project_name: row.get(1)?,
            cost_cents: row.get::<_, i32>(2).unwrap_or(0),
            input_tokens: row.get::<_, i32>(3).unwrap_or(0),
            output_tokens: row.get::<_, i32>(4).unwrap_or(0),
            event_count: row.get::<_, i32>(5).unwrap_or(0),
        })
    })?.filter_map(|r| r.ok()).collect();

    Ok(projects)
}

/// Get spend within a time window
#[tauri::command]
pub async fn get_window_spend(
    db: State<'_, Database>,
    company_id: String,
    window_days: i32,
) -> Result<crate::models::CostSummary> {
    let conn = db.get_connection()?;
    let now = Utc::now();
    let window_start = now - chrono::Duration::days(window_days as i64);

    let spend_cents: i32 = conn.query_row(
        "SELECT COALESCE(SUM(cost_cents), 0) FROM cost_events WHERE company_id = ? AND created_at >= ?",
        rusqlite::params![company_id, window_start.to_rfc3339()],
        |row| row.get(0),
    ).unwrap_or(0);

    let budget_cents: i32 = conn.query_row(
        "SELECT budget_monthly_cents FROM companies WHERE id = ?",
        [&company_id],
        |row| row.get(0),
    ).unwrap_or(0);

    let utilization_percent = if budget_cents > 0 {
        (spend_cents as f64 / budget_cents as f64) * 100.0
    } else {
        0.0
    };

    Ok(crate::models::CostSummary {
        company_id,
        spend_cents,
        budget_cents,
        utilization_percent,
    })
}

/// Create a new cost event
#[tauri::command]
pub async fn create_cost_event(
    db: State<'_, Database>,
    input: CreateCostEvent,
) -> Result<CostEvent> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    let billing_type = input.billing_type.unwrap_or_else(|| "api".to_string());
    let input_tokens = input.input_tokens.unwrap_or(0);
    let output_tokens = input.output_tokens.unwrap_or(0);
    let cache_read_tokens = input.cache_read_tokens.unwrap_or(0);
    let cache_creation_tokens = input.cache_creation_tokens.unwrap_or(0);
    let cost_cents = input.cost_cents.unwrap_or(0);
    let currency = input.currency.unwrap_or_else(|| "usd".to_string());

    conn.execute(
        "INSERT INTO cost_events (id, company_id, agent_id, heartbeat_run_id, provider, model, billing_type, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, cost_cents, currency, context_window, max_output_tokens, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.agent_id,
            input.heartbeat_run_id,
            input.provider,
            input.model,
            billing_type,
            input_tokens,
            output_tokens,
            cache_read_tokens,
            cache_creation_tokens,
            cost_cents,
            currency,
            input.context_window,
            input.max_output_tokens,
            now,
        ],
    )?;

    let mut stmt = conn.prepare("SELECT * FROM cost_events WHERE id = ?")?;
    stmt.query_row([&id], |row| CostEvent::from_row(row))
        .map_err(AppError::from)
}
