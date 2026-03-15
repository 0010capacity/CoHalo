-- Skills table: stores all available skills (global registry)
CREATE TABLE IF NOT EXISTS "skills" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "display_name" text NOT NULL,
  "description" text NOT NULL,
  "category" text NOT NULL DEFAULT 'other',
  "emoji" text,
  "homepage" text,
  "requires_bins" jsonb NOT NULL DEFAULT '[]',
  "requires_env" jsonb NOT NULL DEFAULT '[]',
  "install" jsonb,
  "content" text,
  "is_bundled" boolean NOT NULL DEFAULT true,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "metadata" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "skills_name_unique" UNIQUE ("name")
);

CREATE INDEX IF NOT EXISTS "skills_category_idx" ON "skills" ("category");
CREATE INDEX IF NOT EXISTS "skills_is_enabled_idx" ON "skills" ("is_enabled");

-- Agent-Skills junction table: many-to-many relationship
CREATE TABLE IF NOT EXISTS "agent_skills" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_id" uuid NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
  "skill_id" uuid NOT NULL REFERENCES "skills"("id") ON DELETE CASCADE,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "config" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "agent_skills_agent_idx" ON "agent_skills" ("agent_id");
CREATE INDEX IF NOT EXISTS "agent_skills_skill_idx" ON "agent_skills" ("skill_id");
CREATE INDEX IF NOT EXISTS "agent_skills_unique_idx" ON "agent_skills" ("agent_id", "skill_id");
