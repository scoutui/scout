CREATE TABLE "usage_ping" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"install_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone,
	CONSTRAINT "usage_ping_one_row" CHECK ("usage_ping"."id")
);
