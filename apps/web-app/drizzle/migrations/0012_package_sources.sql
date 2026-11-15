CREATE TABLE "package_sources" (
	"package_name" text PRIMARY KEY NOT NULL,
	"repo_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" text
);
--> statement-breakpoint
ALTER TABLE "package_sources" ADD CONSTRAINT "package_sources_repo_id_repos_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repos"("repo_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_sources" ADD CONSTRAINT "package_sources_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "package_sources_repo_id" ON "package_sources" USING btree ("repo_id");