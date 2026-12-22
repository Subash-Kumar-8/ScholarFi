"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const MIGRATION_PATH = path.join(__dirname, "..", "migrations", "001_init.sql");
const MIGRATION = fs.readFileSync(MIGRATION_PATH, "utf8");

const applyMigrations = async (pool) => {
  await pool.query(MIGRATION);

  // PostgreSQL has no ADD CONSTRAINT IF NOT EXISTS, so guard these upgrades
  // explicitly to keep startup idempotent on databases that already have them.
  const { rows: amountColumns } = await pool.query(
    `SELECT numeric_precision, numeric_scale
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'investments'
       AND column_name = 'amount'`
  );
  const amountColumn = amountColumns[0];
  if (amountColumn && amountColumn.numeric_precision == null) {
    // In-memory emulators do not report numeric precision; plain widening works.
    await pool.query("ALTER TABLE investments ALTER COLUMN amount TYPE NUMERIC(38, 18)");
  } else if (amountColumn && (Number(amountColumn.numeric_precision) !== 38 || Number(amountColumn.numeric_scale) !== 18)) {
    await pool.query("ALTER TABLE investments ALTER COLUMN amount TYPE NUMERIC(38, 18) USING amount::NUMERIC(38, 18)");
  }

  const { rows: unbackfilled } = await pool.query(
    "SELECT 1 FROM investments WHERE amount_wei IS NULL LIMIT 1"
  );
  if (unbackfilled.length) {
    await pool.query(
      "UPDATE investments SET amount_wei = ROUND(amount * 1000000000000000000) WHERE amount_wei IS NULL"
    );
  }

  const { rows: existingConstraints } = await pool.query(
    "SELECT 1 FROM pg_constraint WHERE conname = 'investments_amount_wei_positive'"
  );
  if (!existingConstraints.length) {
    await pool.query(
      "ALTER TABLE investments ADD CONSTRAINT investments_amount_wei_positive CHECK (amount_wei > 0)"
    );
  }

  // Keep the SERIAL sequence ahead of manually inserted on-chain IDs.
  // In-memory emulators do not implement pg_get_serial_sequence/setval.
  try {
    await pool.query(`
      SELECT setval(
        pg_get_serial_sequence('projects', 'id'),
        GREATEST(COALESCE((SELECT MAX(id) FROM projects), 1), 1),
        EXISTS (SELECT 1 FROM projects)
      )
    `);
  } catch (error) {
    if (!/pg_get_serial_sequence|setval/.test(error.message)) throw error;
  }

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
