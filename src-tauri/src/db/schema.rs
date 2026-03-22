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

    // Version 4: Add issue sub-features (comments, labels, read states)
    if current_version < 4 {
        migration_004_issue_subfeatures(conn)?;
        set_schema_version(conn, 4)?;
    }

    // Version 5: Add cost tracking
    if current_version < 5 {
        migration_005_cost_events(conn)?;
        set_schema_version(conn, 5)?;
    }

    // Version 6: Add approvals comments, agent API keys, agent config revisions
    if current_version < 6 {
        migration_006_workflow_tables(conn)?;
        set_schema_version(conn, 6)?;
    }

    // Version 7: Add issue attachments
    if current_version < 7 {
        migration_007_issue_attachments(conn)?;
        set_schema_version(conn, 7)?;
    }

    // Version 8: Add messenger (Discord/Telegram)
    if current_version < 8 {
        migration_008_messenger(conn)?;
        set_schema_version(conn, 8)?;
    }

    // Version 9: Add secret management
    if current_version < 9 {
        migration_009_secrets(conn)?;
        set_schema_version(conn, 9)?;
    }

    // Version 10: Add quota windows
    if current_version < 10 {
        migration_010_quota_windows(conn)?;
        set_schema_version(conn, 10)?;
    }

    // Version 11: Add scheduled tasks
    if current_version < 11 {
        migration_011_scheduled_tasks(conn)?;
        set_schema_version(conn, 11)?;
    }

    // Version 12: Add agent_id to scheduled_tasks
    if current_version < 12 {
        migration_012_scheduled_tasks_agent_id(conn)?;
        set_schema_version(conn, 12)?;
    }

    // Version 13: Add analysis workflow tables
    if current_version < 13 {
        migration_013_analysis_workflows(conn)?;
        set_schema_version(conn, 13)?;
    }

    // Version 14: Extend scheduled_tasks with task_type, workflow_id, and notifications
    if current_version < 14 {
        migration_014_scheduled_tasks_notifications(conn)?;
        set_schema_version(conn, 14)?;
    }

    // Version 15: Add project_id to scheduled_tasks
    if current_version < 15 {
        migration_015_scheduled_tasks_project_id(conn)?;
        set_schema_version(conn, 15)?;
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

/// Migration 004: Add issue sub-features (comments, labels, read states)
fn migration_004_issue_subfeatures(conn: &Connection) -> Result<()> {
    // Issue comments
    conn.execute(
        "CREATE TABLE IF NOT EXISTS issue_comments (
            id TEXT PRIMARY KEY,
            issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
            author_type TEXT NOT NULL DEFAULT 'user',
            author_id TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_issue_comments_issue ON issue_comments(issue_id)",
        [],
    )?;

    // Labels
    conn.execute(
        "CREATE TABLE IF NOT EXISTS labels (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL REFERENCES companies(id),
            name TEXT NOT NULL,
            color TEXT NOT NULL DEFAULT '#6366f1',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(company_id, name)
        )",
        [],
    )?;

    // Issue-Label junction
    conn.execute(
        "CREATE TABLE IF NOT EXISTS issue_labels (
            issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
            label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
            PRIMARY KEY (issue_id, label_id)
        )",
        [],
    )?;

    // Issue read states
    conn.execute(
        "CREATE TABLE IF NOT EXISTS issue_read_states (
            issue_id TEXT PRIMARY KEY REFERENCES issues(id) ON DELETE CASCADE,
            read_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )?;

    Ok(())
}

/// Migration 005: Add cost tracking
fn migration_005_cost_events(conn: &Connection) -> Result<()> {
    // Cost events table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS cost_events (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT,
            heartbeat_run_id TEXT,
            provider TEXT NOT NULL,
            model TEXT NOT NULL,
            billing_type TEXT NOT NULL DEFAULT 'api',
            input_tokens INTEGER NOT NULL DEFAULT 0,
            output_tokens INTEGER NOT NULL DEFAULT 0,
            cache_read_tokens INTEGER NOT NULL DEFAULT 0,
            cache_creation_tokens INTEGER NOT NULL DEFAULT 0,
            cost_cents INTEGER NOT NULL DEFAULT 0,
            currency TEXT NOT NULL DEFAULT 'usd',
            context_window INTEGER,
            max_output_tokens INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (agent_id) REFERENCES agents(id),
            FOREIGN KEY (heartbeat_run_id) REFERENCES heartbeat_runs(id)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_cost_events_company ON cost_events(company_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_cost_events_agent ON cost_events(agent_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_cost_events_run ON cost_events(heartbeat_run_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_cost_events_created ON cost_events(created_at)",
        [],
    )?;

    Ok(())
}

/// Migration 006: Add workflow tables (approval_comments, agent_api_keys, agent_config_revisions)
fn migration_006_workflow_tables(conn: &Connection) -> Result<()> {
    // Approval comments
    conn.execute(
        "CREATE TABLE IF NOT EXISTS approval_comments (
            id TEXT PRIMARY KEY,
            approval_id TEXT NOT NULL,
            author_type TEXT NOT NULL DEFAULT 'user',
            author_id TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (approval_id) REFERENCES approvals(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_approval_comments_approval ON approval_comments(approval_id)",
        [],
    )?;

    // Agent config revisions
    conn.execute(
        "CREATE TABLE IF NOT EXISTS agent_config_revisions (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL,
            config_json TEXT NOT NULL,
            revision_note TEXT,
            created_by TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_agent_config_revisions_agent ON agent_config_revisions(agent_id)",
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

/// Migration 007: Add issue attachments
fn migration_007_issue_attachments(conn: &Connection) -> Result<()> {
    // Issue attachments table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS issue_attachments (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            issue_id TEXT NOT NULL,
            asset_id TEXT NOT NULL,
            issue_comment_id TEXT,
            provider TEXT NOT NULL DEFAULT 'local',
            object_key TEXT NOT NULL,
            content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
            byte_size INTEGER NOT NULL DEFAULT 0,
            sha256 TEXT,
            original_filename TEXT,
            created_by_agent_id TEXT,
            created_by_user_id TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id),
            FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
            FOREIGN KEY (issue_comment_id) REFERENCES issue_comments(id) ON DELETE SET NULL
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_issue_attachments_issue ON issue_attachments(issue_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_issue_attachments_asset ON issue_attachments(asset_id)",
        [],
    )?;

    Ok(())
}

/// Migration 008: Add messenger (Discord/Telegram) tables
fn migration_008_messenger(conn: &Connection) -> Result<()> {
    // Messenger channels table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS messenger_channels (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            channel_type TEXT NOT NULL,
            bot_token TEXT NOT NULL,
            webhook_secret TEXT,
            is_enabled INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_messenger_channels_company ON messenger_channels(company_id)",
        [],
    )?;

    // Messenger sessions table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS messenger_sessions (
            id TEXT PRIMARY KEY,
            channel_id TEXT NOT NULL,
            chat_id TEXT NOT NULL,
            session_type TEXT NOT NULL,
            session_key TEXT NOT NULL,
            agent_id TEXT,
            title TEXT,
            is_active INTEGER NOT NULL DEFAULT 1,
            last_message_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (channel_id) REFERENCES messenger_channels(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_messenger_sessions_channel ON messenger_sessions(channel_id)",
        [],
    )?;
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_messenger_sessions_key ON messenger_sessions(channel_id, session_key)",
        [],
    )?;

    // Inbox messages table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS inbox_messages (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            channel_id TEXT NOT NULL,
            session_id TEXT,
            message_id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            sender_name TEXT,
            content TEXT NOT NULL,
            raw_payload TEXT,
            is_processed INTEGER NOT NULL DEFAULT 0,
            processed_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
            FOREIGN KEY (channel_id) REFERENCES messenger_channels(id) ON DELETE CASCADE,
            FOREIGN KEY (session_id) REFERENCES messenger_sessions(id) ON DELETE SET NULL
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_inbox_messages_company ON inbox_messages(company_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_inbox_messages_session ON inbox_messages(session_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_inbox_messages_unprocessed ON inbox_messages(is_processed, created_at)",
        [],
    )?;

    Ok(())
}

/// Migration 009: Add secret management tables
fn migration_009_secrets(conn: &Connection) -> Result<()> {
    // Company secrets table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS company_secrets (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            key TEXT NOT NULL,
            provider TEXT NOT NULL DEFAULT 'local_encrypted',
            external_ref TEXT,
            latest_version INTEGER NOT NULL DEFAULT 1,
            description TEXT,
            rotated_at TEXT,
            created_by_agent_id TEXT,
            created_by_user_id TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
            UNIQUE(company_id, key)
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_company_secrets_company ON company_secrets(company_id)",
        [],
    )?;

    // Company secret versions table
    conn.execute(
        "CREATE TABLE IF NOT EXISTS company_secret_versions (
            id TEXT PRIMARY KEY,
            company_secret_id TEXT NOT NULL,
            version INTEGER NOT NULL,
            value_encrypted BLOB NOT NULL,
            value_iv BLOB NOT NULL,
            value_tag BLOB NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_secret_id) REFERENCES company_secrets(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_company_secret_versions_secret ON company_secret_versions(company_secret_id)",
        [],
    )?;

    Ok(())
}

/// Migration 010: Add quota windows for usage tracking
fn migration_010_quota_windows(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS quota_windows (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            agent_id TEXT,
            provider TEXT,
            model TEXT,
            window_type TEXT NOT NULL DEFAULT 'daily',
            window_days INTEGER,
            window_start TEXT NOT NULL,
            window_end TEXT NOT NULL,
            limit_cents INTEGER NOT NULL DEFAULT 0,
            limit_tokens INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_quota_windows_company ON quota_windows(company_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_quota_windows_agent ON quota_windows(agent_id)",
        [],
    )?;

    Ok(())
}

/// Migration 011: Add scheduled tasks
fn migration_011_scheduled_tasks(conn: &Connection) -> Result<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS scheduled_tasks (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT NOT NULL,
            cron_expression TEXT NOT NULL,
            prompt TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            last_run_at TEXT,
            next_run_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_company ON scheduled_tasks(company_id)",
        [],
    )?;

    Ok(())
}

/// Migration 012: Add agent_id to scheduled_tasks for custom agent selection
fn migration_012_scheduled_tasks_agent_id(conn: &Connection) -> Result<()> {
    // Check if agent_id column already exists (idempotent)
    let columns: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('scheduled_tasks')")?;
        let rows: Vec<String> = stmt.query_map([], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        rows
    };

    if !columns.contains(&"agent_id".to_string()) {
        conn.execute(
            "ALTER TABLE scheduled_tasks ADD COLUMN agent_id TEXT",
            [],
        )?;
    }

    Ok(())
}

/// Migration 013: Add analysis workflow tables
fn migration_013_analysis_workflows(conn: &Connection) -> Result<()> {
    // Analysis workflows table - defines reusable analysis templates
    conn.execute(
        "CREATE TABLE IF NOT EXISTS analysis_workflows (
            id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            steps_json TEXT NOT NULL,
            is_enabled INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_analysis_workflows_company ON analysis_workflows(company_id)",
        [],
    )?;

    // Analysis runs table - individual execution records
    conn.execute(
        "CREATE TABLE IF NOT EXISTS analysis_runs (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            company_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            triggered_by TEXT,
            trigger_type TEXT NOT NULL DEFAULT 'manual',
            started_at TEXT,
            completed_at TEXT,
            error TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (workflow_id) REFERENCES analysis_workflows(id) ON DELETE CASCADE,
            FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_analysis_runs_workflow ON analysis_runs(workflow_id)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_analysis_runs_company ON analysis_runs(company_id)",
        [],
    )?;

    // Analysis run steps table - individual step results
    conn.execute(
        "CREATE TABLE IF NOT EXISTS analysis_run_steps (
            id TEXT PRIMARY KEY,
            run_id TEXT NOT NULL,
            step_order INTEGER NOT NULL,
            agent_id TEXT,
            agent_role TEXT,
            document_id TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            prompt TEXT,
            result TEXT,
            error TEXT,
            started_at TEXT,
            completed_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (run_id) REFERENCES analysis_runs(id) ON DELETE CASCADE,
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL,
            FOREIGN KEY (document_id) REFERENCES company_documents(id) ON DELETE SET NULL
        )",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_analysis_run_steps_run ON analysis_run_steps(run_id)",
        [],
    )?;

    Ok(())
}

/// Migration 014: Extend scheduled_tasks with task_type, workflow_id, and notifications
fn migration_014_scheduled_tasks_notifications(conn: &Connection) -> Result<()> {
    // Get current columns
    let columns: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('scheduled_tasks')")?;
        let rows: Vec<String> = stmt.query_map([], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        rows
    };

    // Add task_type column if not exists
    if !columns.contains(&"task_type".to_string()) {
        conn.execute(
            "ALTER TABLE scheduled_tasks ADD COLUMN task_type TEXT NOT NULL DEFAULT 'simple'",
            [],
        )?;
    }

    // Add workflow_id column if not exists
    if !columns.contains(&"workflow_id".to_string()) {
        conn.execute(
            "ALTER TABLE scheduled_tasks ADD COLUMN workflow_id TEXT",
            [],
        )?;
    }

    // Add notifications_json column if not exists
    if !columns.contains(&"notifications_json".to_string()) {
        conn.execute(
            "ALTER TABLE scheduled_tasks ADD COLUMN notifications_json TEXT NOT NULL DEFAULT '{}'",
            [],
        )?;
    }

    // Add index for workflow_id
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_workflow ON scheduled_tasks(workflow_id)",
        [],
    )?;

    Ok(())
}

/// Migration 015: Add project_id to scheduled_tasks
fn migration_015_scheduled_tasks_project_id(conn: &Connection) -> Result<()> {
    // Get current columns
    let columns: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('scheduled_tasks')")?;
        let rows: Vec<String> = stmt.query_map([], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        rows
    };

    // Add project_id column if not exists
    if !columns.contains(&"project_id".to_string()) {
        conn.execute(
            "ALTER TABLE scheduled_tasks ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL",
            [],
        )?;
    }

    // Add index for project_id
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_project ON scheduled_tasks(project_id)",
        [],
    )?;

    Ok(())
}
