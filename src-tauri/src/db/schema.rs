use rusqlite::Connection;
use crate::error::Result;

pub fn run_migrations(conn: &Connection) -> Result<()> {
    // Create migrations tracking table first
    create_schema_migrations_table(conn)?;

    // Get current version
    let current_version = get_schema_version(conn)?;

    // Run migrations that haven't been applied yet
    if current_version < 1 {
        // Version 1: Initial schema
        create_companies_table(conn)?;
        create_agents_table(conn)?;
        create_goals_table(conn)?;      // Must be before projects (FK dependency)
        create_projects_table(conn)?;   // Has FK to goals
        create_issues_table(conn)?;
        create_skills_table(conn)?;
        create_agent_skills_table(conn)?;
        create_meetings_table(conn)?;
        create_chat_messages_table(conn)?;
        create_documents_table(conn)?;
        create_heartbeat_runs_table(conn)?;
        create_activity_log_table(conn)?;
        create_approvals_table(conn)?;

        // Mark version 1 as applied
        set_schema_version(conn, 1)?;
    }

    // Version 2: Fix heartbeat_run_events missing seq column
    if current_version < 2 {
        migration_002_fix_heartbeat_run_events_seq(conn)?;
        set_schema_version(conn, 2)?;
    }

    // Version 3: Add goals columns for hierarchy and progress tracking
    if current_version < 3 {
        migration_003_goals_enhancements(conn)?;
        set_schema_version(conn, 3)?;
    }

    Ok(())
}

fn create_schema_migrations_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )?;
    Ok(())
}

fn get_schema_version(conn: &Connection) -> Result<i32> {
    let version: i32 = conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
        [],
        |row| row.get(0),
    ).unwrap_or(0);
    Ok(version)
}

fn set_schema_version(conn: &Connection, version: i32) -> Result<()> {
    conn.execute(
        "INSERT INTO schema_migrations (version) VALUES (?)",
        [version],
    )?;
    Ok(())
}

fn create_companies_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS companies (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'active',
            issue_prefix TEXT NOT NULL DEFAULT 'PAP',
            issue_counter INTEGER NOT NULL DEFAULT 0,
            budget_monthly_cents INTEGER NOT NULL DEFAULT 0,
            spent_monthly_cents INTEGER NOT NULL DEFAULT 0,
            require_board_approval_for_new_agents INTEGER NOT NULL DEFAULT 1,
            github_connection_mode TEXT NOT NULL DEFAULT 'repo_url',
            github_repo_url TEXT,
            github_repo_default_branch TEXT,
            brand_color TEXT,
            template_key TEXT NOT NULL DEFAULT 'balanced_startup',
            workspace_path TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )?;
    Ok(())
}

fn create_agents_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agents (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'general',
            title TEXT,
            icon TEXT,
            status TEXT NOT NULL DEFAULT 'idle',
            reports_to TEXT,
            capabilities TEXT,
            system_prompt TEXT,
            adapter_type TEXT NOT NULL DEFAULT 'process',
            adapter_config TEXT NOT NULL DEFAULT '{}',
            runtime_config TEXT NOT NULL DEFAULT '{}',
            budget_monthly_cents INTEGER NOT NULL DEFAULT 0,
            spent_monthly_cents INTEGER NOT NULL DEFAULT 0,
            permissions TEXT NOT NULL DEFAULT '{}',
            last_heartbeat_at TEXT,
            metadata TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (reports_to) REFERENCES agents(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_agents_company_status ON agents(company_id, status)",
        [],
    )?;
    Ok(())
}

fn create_projects_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            goal_id TEXT,
            name TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'backlog',
            lead_agent_id TEXT,
            target_date TEXT,
            color TEXT,
            archived_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (goal_id) REFERENCES goals(id),
            FOREIGN KEY (lead_agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_projects_company ON projects(company_id)",
        [],
    )?;
    Ok(())
}

fn create_goals_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS goals (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'active',
            target_date TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id)
        )",
        [],
    )?;
    Ok(())
}

fn create_issues_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS issues (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            project_id TEXT,
            goal_id TEXT,
            parent_id TEXT,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'backlog',
            priority TEXT NOT NULL DEFAULT 'medium',
            assignee_agent_id TEXT,
            assignee_user_id TEXT,
            checkout_run_id TEXT,
            execution_run_id TEXT,
            execution_agent_name_key TEXT,
            execution_locked_at TEXT,
            created_by_agent_id TEXT,
            created_by_user_id TEXT,
            issue_number INTEGER,
            identifier TEXT UNIQUE,
            request_depth INTEGER NOT NULL DEFAULT 0,
            billing_code TEXT,
            assignee_adapter_overrides TEXT,
            started_at TEXT,
            completed_at TEXT,
            cancelled_at TEXT,
            hidden_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (project_id) REFERENCES projects(id),
            FOREIGN KEY (goal_id) REFERENCES goals(id),
            FOREIGN KEY (parent_id) REFERENCES issues(id),
            FOREIGN KEY (assignee_agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_issues_company_status ON issues(company_id, status)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_issues_identifier ON issues(identifier)",
        [],
    )?;
    Ok(())
}

fn create_skills_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS skills (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'other',
            emoji TEXT,
            homepage TEXT,
            requires_bins TEXT NOT NULL DEFAULT '[]',
            requires_env TEXT NOT NULL DEFAULT '[]',
            content TEXT,
            installed_providers TEXT NOT NULL DEFAULT '[]',
            is_bundled INTEGER NOT NULL DEFAULT 1,
            is_enabled INTEGER NOT NULL DEFAULT 1,
            metadata TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )?;
    Ok(())
}

fn create_agent_skills_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agent_skills (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL,
            skill_id TEXT NOT NULL,
            is_enabled INTEGER NOT NULL DEFAULT 1,
            config TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
            FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_agent_skills_agent ON agent_skills(agent_id)",
        [],
    )?;
    Ok(())
}

fn create_meetings_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS meetings (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'scheduled',
            started_at TEXT,
            ended_at TEXT,
            summary TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE TABLE IF NOT EXISTS meeting_participants (
            id TEXT PRIMARY KEY,
            meeting_id TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            joined_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE TABLE IF NOT EXISTS meeting_messages (
            id TEXT PRIMARY KEY,
            meeting_id TEXT NOT NULL,
            agent_id TEXT,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    Ok(())
}

fn create_chat_messages_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS chat_messages (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            parent_id TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (agent_id) REFERENCES agents(id),
            FOREIGN KEY (parent_id) REFERENCES chat_messages(id)
        )",
        [],
    )?;
    Ok(())
}

fn create_documents_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS company_documents (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            title TEXT NOT NULL,
            slug TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE TABLE IF NOT EXISTS document_versions (
            id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            content TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (document_id) REFERENCES company_documents(id) ON DELETE CASCADE
        )",
        [],
    )?;
    Ok(())
}

fn create_heartbeat_runs_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS heartbeat_runs (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            invocation_source TEXT DEFAULT 'on_demand',
            wakeup_request_id TEXT,
            task_key TEXT,
            exit_code INTEGER,
            session_id_before TEXT,
            session_id_after TEXT,
            usage_json TEXT,
            cost_cents INTEGER DEFAULT 0,
            context_snapshot TEXT,
            started_at TEXT,
            completed_at TEXT,
            error TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_heartbeat_runs_company ON heartbeat_runs(company_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_heartbeat_runs_agent ON heartbeat_runs(agent_id)",
        [],
    )?;
    conn.execute(
        "CREATE TABLE IF NOT EXISTS heartbeat_run_events (
            id TEXT PRIMARY KEY,
            run_id TEXT NOT NULL,
            seq INTEGER NOT NULL DEFAULT 0,
            event_type TEXT NOT NULL,
            stream TEXT,
            content TEXT,
            payload TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (run_id) REFERENCES heartbeat_runs(id) ON DELETE CASCADE
        )",
        [],
    )?;
    // Only create index if seq column exists (handles migration from old schema)
    let seq_exists: bool = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info('heartbeat_run_events') WHERE name='seq'",
        [],
        |row| row.get::<_, i32>(0),
    ).unwrap_or(0) > 0;
    if seq_exists {
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_heartbeat_run_events_run ON heartbeat_run_events(run_id, seq)",
            [],
        )?;
    }

    // Agent runtime state table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agent_runtime_state (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL UNIQUE,
            company_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'idle',
            current_run_id TEXT,
            last_run_at TEXT,
            last_run_status TEXT,
            consecutive_failures INTEGER DEFAULT 0,
            total_runs INTEGER DEFAULT 0,
            total_cost_cents INTEGER DEFAULT 0,
            session_params TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
            FOREIGN KEY (current_run_id) REFERENCES heartbeat_runs(id)
        )",
        [],
    )?;

    // Agent task sessions table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agent_task_sessions (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL,
            task_key TEXT NOT NULL,
            session_params TEXT NOT NULL,
            display_id TEXT,
            last_used_at TEXT NOT NULL DEFAULT (datetime('now')),
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
            UNIQUE(agent_id, task_key)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_agent_task_sessions_agent ON agent_task_sessions(agent_id)",
        [],
    )?;

    // Wakeup requests table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agent_wakeup_requests (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            source TEXT NOT NULL,
            trigger_detail TEXT,
            reason TEXT,
            payload TEXT,
            status TEXT NOT NULL DEFAULT 'queued',
            coalesced_count INTEGER DEFAULT 0,
            idempotency_key TEXT,
            run_id TEXT,
            requested_at TEXT NOT NULL DEFAULT (datetime('now')),
            claimed_at TEXT,
            finished_at TEXT,
            error TEXT
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_wakeup_requests_agent_status ON agent_wakeup_requests(agent_id, status)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_wakeup_requests_company ON agent_wakeup_requests(company_id)",
        [],
    )?;

    Ok(())
}

fn create_activity_log_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS activity_log (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT,
            action TEXT NOT NULL,
            entity_type TEXT NOT NULL,
            entity_id TEXT,
            metadata TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    Ok(())
}

fn create_approvals_table(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS approvals (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            request_type TEXT NOT NULL,
            request_data TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            requested_by_agent_id TEXT,
            reviewed_by TEXT,
            reviewed_at TEXT,
            comment TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (requested_by_agent_id) REFERENCES agents(id)
        )",
        [],
    )?;
    Ok(())
}

/// Migration 002: Fix heartbeat_run_events missing seq column
/// This handles databases created before the seq column was added
fn migration_002_fix_heartbeat_run_events_seq(conn: &Connection) -> Result<()> {
    // Check if the seq column exists
    let seq_exists: bool = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info('heartbeat_run_events') WHERE name='seq'",
        [],
        |row| row.get::<_, i32>(0),
    ).unwrap_or(0) > 0;

    if !seq_exists {
        // Add the seq column
        conn.execute(
            "ALTER TABLE heartbeat_run_events ADD COLUMN seq INTEGER NOT NULL DEFAULT 0",
            [],
        )?;
    }

    // Create the index (safe now that seq column exists)
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_heartbeat_run_events_run ON heartbeat_run_events(run_id, seq)",
        [],
    )?;

    Ok(())
}

/// Migration 003: Add goals columns for hierarchy and progress tracking
fn migration_003_goals_enhancements(conn: &Connection) -> Result<()> {
    // Check which columns already exist (idempotent ALTER TABLE)
    let columns: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('goals')")?;
        let rows: Vec<String> = stmt.query_map([], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        rows
    };

    if !columns.contains(&"parent_id".to_string()) {
        conn.execute(
            "ALTER TABLE goals ADD COLUMN parent_id TEXT",
            [],
        )?;
    }
    if !columns.contains(&"progress_percent".to_string()) {
        conn.execute(
            "ALTER TABLE goals ADD COLUMN progress_percent INTEGER NOT NULL DEFAULT 0",
            [],
        )?;
    }
    if !columns.contains(&"progress_note".to_string()) {
        conn.execute(
            "ALTER TABLE goals ADD COLUMN progress_note TEXT",
            [],
        )?;
    }
    if !columns.contains(&"status_reason".to_string()) {
        conn.execute(
            "ALTER TABLE goals ADD COLUMN status_reason TEXT",
            [],
        )?;
    }

    // Create index for parent_id lookups
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_goals_parent ON goals(parent_id)",
        [],
    )?;

    Ok(())
}
