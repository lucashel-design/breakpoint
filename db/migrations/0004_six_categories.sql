ALTER TYPE "public"."problem_category" ADD VALUE 'build';--> statement-breakpoint
ALTER TYPE "public"."problem_category" ADD VALUE 'security';--> statement-breakpoint
-- Existing analyses were checked for four categories only (ADR 016): add the
-- column with that value first, then make all six the default for new rows.
ALTER TABLE "analyses" ADD COLUMN "checked_categories" text[] DEFAULT '{bug,dependency,secret,integration}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "analyses" ALTER COLUMN "checked_categories" SET DEFAULT '{bug,dependency,secret,integration,build,security}'::text[];--> statement-breakpoint
ALTER TABLE "problems" ADD COLUMN "attack_scenario" text;--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_attack_scenario_size" CHECK (char_length("problems"."attack_scenario") <= 20000);