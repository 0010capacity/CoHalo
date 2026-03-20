use rusqlite::Connection;
use crate::error::Result;

pub fn run_migrations(conn: &Connection) -> Result<()> {
    create_companies_table(conn)?;
    create_agents_table(conn)?;
    create_projects_table(conn)?;
    create_goals_table(conn)?;
    create_issues_table(conn)?;
    create_skills_table(conn)?;
    create_agent_skills_table(conn)?;
    create_meetings_table(conn)?;
    create_chat_messages_table(conn)?;
    create_documents_table(conn)?;
    create_heartbeat_runs_table(conn)?;
    create_activity_log_table(conn)?;
    create_approvals_table(conn)?;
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
        "CREATE TABLE IF NOT EXISTS heartbeat_run_events (
            id TEXT PRIMARY KEY,
            run_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            payload TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (run_id) REFERENCES heartbeat_runs(id) ON DELETE CASCADE
        )",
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
