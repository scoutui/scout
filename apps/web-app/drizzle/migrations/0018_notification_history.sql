CREATE TABLE "notification_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"destination_id" text NOT NULL,
	"message" text,
	"repo_id" text,
	"finished_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"sent" boolean NOT NULL,
	"failure_reason" text,
	"tries" integer NOT NULL,
	CONSTRAINT "notification_deliveries_message" CHECK ("notification_deliveries"."message" IN ('new-deprecated-uses', 'finished-migrations')),
	CONSTRAINT "notification_deliveries_test" CHECK (("notification_deliveries"."message" IS NULL) = ("notification_deliveries"."repo_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "failed_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "failure_reason" text;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_destination_id_notification_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."notification_destinations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_deliveries_latest" ON "notification_deliveries" USING btree ("destination_id","finished_at" DESC NULLS LAST,"id" DESC NULLS LAST);