-- Add default_pack_key column to projects table
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "default_pack_key" text;

-- Workflow packs table: stores workflow pack definitions
CREATE TABLE IF NOT EXISTS "workflow_packs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "key" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "input_schema" jsonb NOT NULL,
  "prompt_preset" jsonb NOT NULL,
  "qa_rules" jsonb NOT NULL,
  "output_template" jsonb NOT NULL,
  "routing_keywords" jsonb NOT NULL DEFAULT '[]',
  "cost_profile" jsonb NOT NULL,
  "is_enabled" boolean NOT NULL DEFAULT true,
  "is_built_in" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "workflow_packs_key_unique" UNIQUE ("key")
);

CREATE INDEX IF NOT EXISTS "workflow_packs_key_idx" ON "workflow_packs" ("key");
CREATE INDEX IF NOT EXISTS "workflow_packs_is_enabled_idx" ON "workflow_packs" ("is_enabled");
