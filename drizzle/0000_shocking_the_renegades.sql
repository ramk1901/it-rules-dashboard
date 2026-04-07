CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_used" text NOT NULL,
	"run_type" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now(),
	"completed_at" timestamp with time zone,
	"findings_count" integer DEFAULT 0 NOT NULL,
	"tool_calls_made" integer DEFAULT 0 NOT NULL,
	"queries_used" text[],
	"error_message" text
);
--> statement-breakpoint
CREATE TABLE "case_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"case_id" integer,
	"event_date" date,
	"event_type" text,
	"description" text,
	"source_finding_id" integer
);
--> statement-breakpoint
CREATE TABLE "cases" (
	"id" serial PRIMARY KEY NOT NULL,
	"case_identifier" text,
	"short_name" text,
	"court" text,
	"case_type" text,
	"petitioner" text,
	"respondent" text,
	"subject" text,
	"status" text DEFAULT 'pending',
	"next_hearing_date" date,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "cases_case_identifier_unique" UNIQUE("case_identifier")
);
--> statement-breakpoint
CREATE TABLE "citations" (
	"id" serial PRIMARY KEY NOT NULL,
	"finding_id" integer,
	"case_citation" text,
	"court" text,
	"date" date,
	"key_paragraph" text,
	"holding_summary" text
);
--> statement-breakpoint
CREATE TABLE "entities" (
	"id" serial PRIMARY KEY NOT NULL,
	"entity_type" text NOT NULL,
	"canonical_name" text NOT NULL,
	"aliases" text[]
);
--> statement-breakpoint
CREATE TABLE "finding_entities" (
	"finding_id" integer NOT NULL,
	"entity_id" integer NOT NULL,
	"relationship" text
);
--> statement-breakpoint
CREATE TABLE "findings" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" uuid,
	"title" text NOT NULL,
	"source_url" text NOT NULL,
	"source_domain" text,
	"source_type" text,
	"published_date" date,
	"found_at" timestamp with time zone DEFAULT now(),
	"category" text NOT NULL,
	"raw_excerpt" text,
	"summary" text,
	"entities" jsonb,
	"relevance_score" real,
	"importance" text DEFAULT 'normal' NOT NULL,
	"model_used" text NOT NULL,
	"case_identifier" text,
	CONSTRAINT "findings_source_url_unique" UNIQUE("source_url")
);
--> statement-breakpoint
CREATE TABLE "regulatory_calendar" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_date" date,
	"event_type" text,
	"description" text,
	"source_finding_id" integer,
	"status" text DEFAULT 'upcoming' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rss_candidates" (
	"id" serial PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"headline" text,
	"source_id" integer,
	"published_at" timestamp with time zone,
	"snippet" text,
	"fetched_at" timestamp with time zone DEFAULT now(),
	"processed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "rss_candidates_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"tier" integer NOT NULL,
	"base_url" text NOT NULL,
	"rss_url" text,
	"crawl_strategy" text,
	"twitter_handle" text,
	"active" boolean DEFAULT true NOT NULL,
	"last_crawled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "weekly_briefings" (
	"id" serial PRIMARY KEY NOT NULL,
	"week_ending" date NOT NULL,
	"briefing_markdown" text NOT NULL,
	"lead_development" text,
	"gap_report" text,
	"next_week_watchlist" text[],
	"findings_count" integer,
	"generated_at" timestamp with time zone DEFAULT now(),
	"opus_run_id" uuid
);
--> statement-breakpoint
ALTER TABLE "case_events" ADD CONSTRAINT "case_events_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_events" ADD CONSTRAINT "case_events_source_finding_id_findings_id_fk" FOREIGN KEY ("source_finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citations" ADD CONSTRAINT "citations_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_entities" ADD CONSTRAINT "finding_entities_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_entities" ADD CONSTRAINT "finding_entities_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_case_identifier_cases_case_identifier_fk" FOREIGN KEY ("case_identifier") REFERENCES "public"."cases"("case_identifier") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regulatory_calendar" ADD CONSTRAINT "regulatory_calendar_source_finding_id_findings_id_fk" FOREIGN KEY ("source_finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rss_candidates" ADD CONSTRAINT "rss_candidates_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_briefings" ADD CONSTRAINT "weekly_briefings_opus_run_id_agent_runs_id_fk" FOREIGN KEY ("opus_run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;