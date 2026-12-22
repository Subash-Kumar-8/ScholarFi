"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const MIGRATION_PATH = path.join(__dirname, "..", "migrations", "001_init.sql");
const MIGRATION = fs.readFileSync(MIGRATION_PATH, "utf8");

const applyMigrations = async (pool) => {
  await pool.query(MIGRATION);
  return pool;
};

const createDb = async ({
  databaseUrl,
  databaseSsl = false,
  databaseTls = false,
  dbPoolMax = 10,
} = {}) => {
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured.");

  // Production and Neon require verified TLS. Upgrade sslmode=require to
  // verify-full so pg validates the server certificate instead of accepting any.
  const requireTls = databaseTls || databaseSsl;
  let connectionString = databaseUrl;
  if (requireTls) {
    connectionString = /[?&]sslmode=/.test(connectionString)
      ? connectionString.replace(/sslmode=[^&]+/i, "sslmode=verify-full")
      : `${connectionString}${connectionString.includes("?") ? "&" : "?"}sslmode=verify-full`;
  }

  const poolConfig = { connectionString, max: dbPoolMax };
  if (requireTls) poolConfig.ssl = { rejectUnauthorized: true };
  const pool = new Pool(poolConfig);

  try {
    await applyMigrations(pool);
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
};

module.exports = { createDb, applyMigrations, MIGRATION };
