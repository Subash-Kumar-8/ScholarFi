-- ScholarFi PostgreSQL schema. Applied automatically on API startup.

CREATE TABLE IF NOT EXISTS users (
  address     TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('scholar', 'investor')),
  created_at  BIGINT NOT NULL,
  updated_at  BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL,
  github_link  TEXT NOT NULL DEFAULT '',
  owner        TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'Research',
  goal         NUMERIC(20, 6) NOT NULL CHECK (goal > 0),
  funded       NUMERIC(20, 6) NOT NULL DEFAULT 0,
  created_at   BIGINT NOT NULL,
  tx_hash      TEXT UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner);

CREATE TABLE IF NOT EXISTS milestones (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  done        BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id);

CREATE TABLE IF NOT EXISTS investments (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  investor    TEXT NOT NULL,
  amount      NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  date        BIGINT NOT NULL,
  tx_hash     TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_investments_project ON investments(project_id);
CREATE INDEX IF NOT EXISTS idx_investments_investor ON investments(investor);

CREATE TABLE IF NOT EXISTS messages (
  id           SERIAL PRIMARY KEY,
  from_address TEXT NOT NULL,
  to_address   TEXT NOT NULL,
  text         TEXT NOT NULL,
  date         BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_from ON messages(from_address);
CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_address);

CREATE TABLE IF NOT EXISTS requests (
  id           SERIAL PRIMARY KEY,
  from_address TEXT NOT NULL,
  to_address   TEXT NOT NULL,
  date         BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_from ON requests(from_address);

CREATE TABLE IF NOT EXISTS used_signatures (
  signature_hash TEXT PRIMARY KEY,
  expires_at     BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_used_signatures_expires ON used_signatures(expires_at);

-- Shared rate-limit counters (express-rate-limit store across API replicas).
CREATE TABLE IF NOT EXISTS rate_limit_hits (
  key        TEXT PRIMARY KEY,
  count      INTEGER NOT NULL,
  reset_time BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_reset ON rate_limit_hits(reset_time);
