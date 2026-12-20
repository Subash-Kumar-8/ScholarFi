"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  address     TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('scholar', 'investor')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL,
  github_link  TEXT NOT NULL DEFAULT '',
  owner        TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'Research',
  goal         REAL NOT NULL CHECK (goal > 0),
  funded       REAL NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  tx_hash      TEXT UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner);

CREATE TABLE IF NOT EXISTS milestones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  done        INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id);

CREATE TABLE IF NOT EXISTS investments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  investor    TEXT NOT NULL,
  amount      REAL NOT NULL CHECK (amount > 0),
  date        INTEGER NOT NULL,
  tx_hash     TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_investments_project ON investments(project_id);
CREATE INDEX IF NOT EXISTS idx_investments_investor ON investments(investor);

CREATE TABLE IF NOT EXISTS messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  from_address TEXT NOT NULL,
  to_address   TEXT NOT NULL,
  text         TEXT NOT NULL,
  date         INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_from ON messages(from_address);
CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_address);

CREATE TABLE IF NOT EXISTS requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  from_address TEXT NOT NULL,
  to_address   TEXT NOT NULL,
  date         INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_from ON requests(from_address);

CREATE TABLE IF NOT EXISTS used_signatures (
  signature_hash TEXT PRIMARY KEY,
  expires_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_used_signatures_expires ON used_signatures(expires_at);
`;

const createDb = (dbPath = ":memory:") => {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(SCHEMA);
  return db;
};

module.exports = { createDb, SCHEMA };
