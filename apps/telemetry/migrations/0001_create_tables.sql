-- One row per dashboard per day, kept for 90 days.
CREATE TABLE pings (
  day TEXT NOT NULL,
  install_id TEXT NOT NULL,
  version TEXT NOT NULL,
  scout_chart INTEGER NOT NULL,
  repos INTEGER NOT NULL,
  scans INTEGER NOT NULL,
  saved_charts INTEGER NOT NULL,
  tags INTEGER NOT NULL,
  governance_records INTEGER NOT NULL,
  people_signed_in_30d INTEGER NOT NULL,
  repos_react INTEGER NOT NULL,
  repos_vue INTEGER NOT NULL,
  repos_angular INTEGER NOT NULL,
  repos_web_components INTEGER NOT NULL,
  repos_other INTEGER NOT NULL,
  PRIMARY KEY (day, install_id)
) WITHOUT ROWID;

-- Totals across all dashboards for each day whose pings are older than 90 days.
CREATE TABLE daily_totals (
  day TEXT PRIMARY KEY,
  installs INTEGER NOT NULL,
  scout_chart_installs INTEGER NOT NULL,
  repos INTEGER NOT NULL,
  scans INTEGER NOT NULL,
  saved_charts INTEGER NOT NULL,
  tags INTEGER NOT NULL,
  governance_records INTEGER NOT NULL,
  people_signed_in_30d INTEGER NOT NULL,
  repos_react INTEGER NOT NULL,
  repos_vue INTEGER NOT NULL,
  repos_angular INTEGER NOT NULL,
  repos_web_components INTEGER NOT NULL,
  repos_other INTEGER NOT NULL
) WITHOUT ROWID;
