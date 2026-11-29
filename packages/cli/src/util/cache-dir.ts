import { homedir } from "node:os";
import { join } from "node:path";

/** The folder Scout keeps files in between runs: `scoutui` in XDG_CACHE_HOME, else in `~/.cache`. */
export function scoutCacheDir(env: NodeJS.ProcessEnv = process.env): string {
  // biome-ignore lint/complexity/useLiteralKeys: env access
  const xdg = env["XDG_CACHE_HOME"];
  return join(xdg && xdg.trim() !== "" ? xdg : join(homedir(), ".cache"), "scoutui");
}
