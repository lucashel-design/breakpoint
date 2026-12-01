CREATE TABLE "credit_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"credits" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_usage_positive" CHECK ("credit_usage"."credits" > 0)
);
--> statement-breakpoint
ALTER TABLE "credit_usage" ADD CONSTRAINT "credit_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_usage_user_created_idx" ON "credit_usage" USING btree ("user_id","created_at");--> statement-breakpoint
-- Backfill: credits already spent before the ledger existed (standard 1, deep 20 per chunk).
INSERT INTO "credit_usage" ("user_id", "credits", "created_at")
SELECT "user_id",
       "chunks_done" * CASE WHEN "mode" = 'deep' THEN 20 ELSE 1 END,
       "created_at"
FROM "analyses"
WHERE "chunks_done" > 0;
