# Telemetry receiver

The Cloudflare Worker at `telemetry.scoutui.dev` that receives the dashboard's anonymous daily usage ping and stores it in Cloudflare D1.

## What it stores

`POST /v1/ping` takes a JSON body with these fields:

| Field | What it is |
| --- | --- |
| `install_id` | A random UUID the dashboard creates |
| `version` | The dashboard's version |
| `scout_chart` | Whether Scout's Helm chart deployed the dashboard |
| `repos`, `scans`, `saved_charts`, `tags`, `governance_records` | How many of each the dashboard stores |
| `people_signed_in_30d` | How many people signed in to the dashboard in the last 30 days |
| `repos_by_framework` | How many repos use components of each framework: `react`, `vue`, `angular`, `web_components`, and `other` |

The Worker stores each framework count in its own column, such as `repos_react`. It drops any other field or framework and rejects a ping that doesn't match with a 400. It stores each ping in `pings` under the UTC date it arrived, one row per dashboard per day, and ignores a second ping from the same dashboard that day.

It doesn't read the request's IP address, headers, or Cloudflare's location data, and its logs are off (`observability` in `wrangler.jsonc`).

It keeps each day's pings for 90 days. Once they're 90 days old, its 03:30 UTC run adds them up into one row in `daily_totals` and deletes them.

## Read the data

Run a query in the Cloudflare dashboard, under **Storage & databases** → **D1** → `scout-telemetry` → **Console**, or from this folder:

```bash
npx wrangler d1 execute scout-telemetry --remote --command "<query>"
```

How many dashboards sent a ping in the last 7 days:

```sql
SELECT COUNT(DISTINCT install_id) AS dashboards
FROM pings
WHERE day >= date('now', '-7 days');
```

Which versions they ran yesterday:

```sql
SELECT version, COUNT(*) AS dashboards
FROM pings
WHERE day = date('now', '-1 day')
GROUP BY version
ORDER BY dashboards DESC;
```

How many repos used each framework yesterday:

```sql
SELECT SUM(repos_react) AS react, SUM(repos_vue) AS vue, SUM(repos_angular) AS angular,
  SUM(repos_web_components) AS web_components, SUM(repos_other) AS other
FROM pings
WHERE day = date('now', '-1 day');
```

Totals for every day, including days already rolled up:

```sql
SELECT day, installs, repos, scans, people_signed_in_30d FROM daily_totals
UNION ALL
SELECT day, COUNT(*), SUM(repos), SUM(scans), SUM(people_signed_in_30d) FROM pings GROUP BY day
ORDER BY day;
```

## Test and deploy

`yarn workspace @scoutui/telemetry test` runs the Worker in the Workers runtime against a local D1 database.

To deploy, run this from `main` after a change merges, signed in to the Cloudflare account with `npx wrangler login`:

```bash
yarn workspace @scoutui/telemetry deploy
```

It applies any new migrations in `migrations/` to the live database, then deploys the Worker.
