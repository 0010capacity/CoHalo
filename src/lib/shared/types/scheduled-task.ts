export interface ScheduledTask {
  id: string;
  company_id: string;
  project_id: string | null;
  name: string;
  cron_expression: string;
  prompt: string;
  enabled: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
  updated_at: string;
}
