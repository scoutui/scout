ALTER TABLE "notification_destinations" DROP CONSTRAINT "notification_destinations_type";--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD COLUMN "secret_encrypted" text;--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD COLUMN "failure_reason" text;--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD CONSTRAINT "notification_destinations_secret" CHECK (("notification_destinations"."type" = 'webhook') = ("notification_destinations"."secret_encrypted" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "notification_destinations" ADD CONSTRAINT "notification_destinations_type" CHECK ("notification_destinations"."type" IN ('slack', 'webhook'));