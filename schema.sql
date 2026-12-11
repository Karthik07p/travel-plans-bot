-- AXIS Travel Plans: one row per on-site meeting + an action log.
CREATE TABLE IF NOT EXISTS visits (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  company           TEXT NOT NULL,
  city              TEXT NOT NULL,
  address           TEXT,
  starts_at         INTEGER NOT NULL,          -- unix seconds
  duration_min      INTEGER NOT NULL DEFAULT 60,
  contact           TEXT,
  objective         TEXT,
  deal_value        TEXT,
  deal_stage        TEXT,
  deal_link         TEXT,
  notes             TEXT,
  bde_id            TEXT,                      -- Slack user id of the BDE who logged it
  bde_name          TEXT,
  tagged            TEXT NOT NULL DEFAULT '[]', -- JSON array of Slack ids asked to go
  confirmed         TEXT NOT NULL DEFAULT '[]', -- JSON array of Slack ids who said "I'll go"
  declined          TEXT NOT NULL DEFAULT '[]', -- JSON array of Slack ids who said "Can't make it"
  status            TEXT NOT NULL DEFAULT 'open', -- open | visited | cancelled
  outcome           TEXT,
  reschedule_count  INTEGER NOT NULL DEFAULT 0,
  channel           TEXT,
  message_ts        TEXT,
  permalink         TEXT,
  gcal_event_id     TEXT,
  last_nudge_at     INTEGER,
  outcome_prompted  INTEGER NOT NULL DEFAULT 0,
  trip_id           INTEGER,                   -- set when booked into a traveller's trip
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS visits_starts ON visits(starts_at);

-- A traveller's trip, announced with /trip (e.g. Jordan, Dubai, 2026-12-15 to 2026-12-18).
CREATE TABLE IF NOT EXISTS trips (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  traveller_id  TEXT NOT NULL,               -- Slack id of the traveller
  city          TEXT NOT NULL,
  from_day      TEXT NOT NULL,               -- YYYY-MM-DD (IST)
  to_day        TEXT NOT NULL,               -- YYYY-MM-DD (IST), inclusive
  base_area     TEXT,
  notes         TEXT,
  created_by    TEXT,
  status        TEXT NOT NULL DEFAULT 'open', -- open | cancelled
  channel       TEXT,
  message_ts    TEXT,
  permalink     TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trips_to ON trips(to_day);

CREATE TABLE IF NOT EXISTS visit_log (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id  INTEGER NOT NULL,
  at        INTEGER NOT NULL,
  actor_id  TEXT,
  action    TEXT NOT NULL,
  detail    TEXT
);
CREATE INDEX IF NOT EXISTS visit_log_visit ON visit_log(visit_id);
