CREATE TABLE "notification_destination_repos" (
	"destination_id" text NOT NULL,
	"repo_id" text NOT NULL,
	CONSTRAINT "notification_destination_repos_destination_id_repo_id_pk" PRIMARY KEY("destination_id","repo_id")
);
--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD COLUMN "messages" text[] DEFAULT '{"new-deprecated-uses"}' NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD COLUMN "all_repos" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "message" text;--> statement-breakpoint
UPDATE "notifications" SET "message" = 'new-deprecated-uses';--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "message" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_destination_id_scan_id_pk";--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_destination_id_scan_id_message_pk" PRIMARY KEY("destination_id","scan_id","message");--> statement-breakpoint
ALTER TABLE "notification_destination_repos" ADD CONSTRAINT "notification_destination_repos_destination_id_notification_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."notification_destinations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_destination_repos" ADD CONSTRAINT "notification_destination_repos_repo_id_repos_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repos"("repo_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD CONSTRAINT "notification_destinations_messages" CHECK (cardinality("notification_destinations"."messages") > 0 AND "notification_destinations"."messages" <@ ARRAY['new-deprecated-uses', 'finished-migrations']);--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_message" CHECK ("notifications"."message" IN ('new-deprecated-uses', 'finished-migrations'));
