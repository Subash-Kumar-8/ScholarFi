"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { loadConfig } = require("../src/config");

test("production requires DATABASE_URL, TLS sslmode, and CORS_ORIGIN", () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: "production" }),
    /DATABASE_URL must be set in production/
  );
  assert.throws(
    () => loadConfig({ NODE_ENV: "production", DATABASE_URL: "postgres://user:pass@db:5432/scholarfi" }),
    /sslmode=require|sslmode=verify-full/
  );
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://user:pass@db:5432/scholarfi?sslmode=require",
      }),
    /CORS_ORIGIN must be set in production/
  );

  const config = loadConfig({
    NODE_ENV: "production",
    DATABASE_URL: "postgres://user:pass@db:5432/scholarfi?sslmode=require",
    CORS_ORIGIN: "https://scholarfi.example.com",
  });
  assert.equal(config.databaseUrl, "postgres://user:pass@db:5432/scholarfi?sslmode=require");
  assert.equal(config.isProduction, true);
  assert.equal(config.requireChainProof, true);
  assert.equal(config.requireScopedSignature, true);
  assert.equal(config.databaseTls, true);
});

test("database pool size is validated", () => {
  assert.throws(
    () => loadConfig({ DB_POOL_MAX: "0" }),
    /DB_POOL_MAX must be an integer/
  );
  assert.equal(loadConfig({ DB_POOL_MAX: "25" }).dbPoolMax, 25);
});
