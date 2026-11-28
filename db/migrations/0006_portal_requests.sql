CREATE TABLE "portal_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"requester_account" text NOT NULL,
	"requester_name" text NOT NULL,
	"subject" text NOT NULL,
	"detail" text NOT NULL,
	"priority" "RequestPriority" DEFAULT 'MEDIUM' NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"route" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_requests_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE INDEX "portal_requests_requester_idx" ON "portal_requests" USING btree ("requester_account","submitted_at");