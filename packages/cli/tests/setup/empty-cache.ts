import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// Keeps every suite off the real cache folder: each test file gets its own empty one, which the CLI processes it
// starts inherit, and it's removed after the file's tests.
const dir = join(tmpdir(), `scout-cache-${randomUUID()}`);
process.env.XDG_CACHE_HOME = dir;

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});
