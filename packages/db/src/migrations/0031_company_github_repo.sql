ALTER TABLE "companies"
ADD COLUMN "github_connection_mode" text NOT NULL DEFAULT 'repo_url';

ALTER TABLE "companies"
ADD COLUMN "github_repo_url" text;

ALTER TABLE "companies"
ADD COLUMN "github_repo_default_branch" text;
