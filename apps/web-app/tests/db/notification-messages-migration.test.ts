import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withReadModelDatabase } from "../helpers/read-model-db";

const { DATABASE_URL: databaseUrl } = process.env;
describe.skipIf(!databaseUrl)("notification messages migration", { timeout: 30_000 }, () => {
  it("gives the channels and queued messages from before the upgrade New deprecated uses about every repo", async () => {
    await withReadModelDatabase(async pool => {
      await pool.query(`DROP TABLE notification_destination_repos;
        ALTER TABLE notification_destinations DROP COLUMN messages, DROP COLUMN all_repos;
        ALTER TABLE notifications DROP COLUMN message, ADD CONSTRAINT notifications_destination_id_scan_id_pk PRIMARY KEY (destination_id, scan_id)`);
      await pool.query(`INSERT INTO repos (repo_id) VALUES ('acme/web');
        INSERT INTO scans (scan_id, repo_id, committed_at, commit_sha, scanner_version) VALUES ('after', 'acme/web', now(), 'b', '1.0.0');
        INSERT INTO notification_destinations (id, type, name, url_encrypted) VALUES ('design-system', 'slack', '#design-system', 'encrypted');
        INSERT INTO notifications (destination_id, scan_id) VALUES ('design-system', 'after')`);

      await pool.query(readFileSync(new URL("../../drizzle/migrations/0015_notification_messages.sql", import.meta.url), "utf8"));

      expect((await pool.query("SELECT id, messages, all_repos FROM notification_destinations")).rows)
        .toEqual([{ id: "design-system", messages: ["new-deprecated-uses"], all_repos: true }]);
      await pool.query("INSERT INTO notifications (destination_id, scan_id, message) VALUES ('design-system', 'after', 'finished-migrations')");
      expect((await pool.query("SELECT scan_id, message FROM notifications ORDER BY message")).rows).toEqual([
        { scan_id: "after", message: "finished-migrations" },
        { scan_id: "after", message: "new-deprecated-uses" },
      ]);
      for (const messages of ["{}", "{weekly-summary}"]) {
        await expect(pool.query("UPDATE notification_destinations SET messages = $1", [messages])).rejects.toThrow(/notification_destinations_messages/);
      }
    });
  });
});
