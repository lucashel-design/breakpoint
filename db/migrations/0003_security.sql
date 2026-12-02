CREATE TABLE "action_rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "action_rate_limits_count_positive" CHECK ("action_rate_limits"."count" > 0)
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "problems" DROP CONSTRAINT "problems_snippet_size";--> statement-breakpoint
ALTER TABLE "problems" ADD CONSTRAINT "problems_snippet_size" CHECK (char_length("problems"."snippet") <= 20000);