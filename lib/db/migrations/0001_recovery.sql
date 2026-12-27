-- Harmless on a database that already has these tables (created earlier with "push").
CREATE TABLE IF NOT EXISTS "recovery_codes" (
	"name_key" text NOT NULL,
	"code_hash" text NOT NULL,
	"player_id" text NOT NULL,
	"nickname" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recovery_codes_name_key_code_hash_pk" PRIMARY KEY("name_key","code_hash"),
	CONSTRAINT "recovery_codes_player_id_unique" UNIQUE("player_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recovery_guesses" (
	"name_key" text PRIMARY KEY NOT NULL,
	"recent" integer NOT NULL,
	"today" integer NOT NULL,
	"made" integer NOT NULL,
	"day_ends" timestamp with time zone NOT NULL,
	"blocked_until" timestamp with time zone
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recovery_guesses_day_idx" ON "recovery_guesses" USING btree ("day_ends");
