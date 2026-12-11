import { valid } from "semver";
import { z } from "zod";

const MAX_COUNT = 2_147_483_647;

const count = z.number().int().min(0).max(MAX_COUNT);

const reposByFramework = z.object({
  react: count,
  vue: count,
  angular: count,
  web_components: count,
  other: count,
});

/** The frameworks `repos_by_framework` counts repos for. */
export const FRAMEWORKS = reposByFramework.keyof().options;

/**
 * The ping a dashboard sends once a day. Parsing drops any field not listed
 * here, so it is never stored.
 */
export const pingSchema = z.object({
  install_id: z.string().uuid(),
  version: z
    .string()
    .max(64)
    .refine((version) => valid(version) === version, "Expected a semver version"),
  scout_chart: z.boolean(),
  repos: count,
  scans: count,
  saved_charts: count,
  tags: count,
  governance_records: count,
  people_signed_in_30d: count,
  repos_by_framework: reposByFramework,
});

export type Ping = z.infer<typeof pingSchema>;
