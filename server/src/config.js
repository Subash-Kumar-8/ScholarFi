"use strict";

const path = require("node:path");

const intFrom = (env, name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const raw = String(env[name] ?? "").trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
};

const numberFrom = (env, name, fallback, { min = 0 } = {}) => {
  const raw = String(env[name] ?? "").trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min) {
    throw new Error(`${name} must be a number greater than or equal to ${min}.`);
  }
  return value;
};

const boolFrom = (env, name, fallback) => {
  const raw = String(env[name] ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  return ["1", "true", "yes", "on"].includes(raw);
};

const corsFrom = (env) => {
  const raw = String(env.CORS_ORIGIN ?? "").trim();
  if (!raw) return "*";
  const list = raw.split(",").map((item) => item.trim()).filter(Boolean);
  return list.length === 1 ? list[0] : list;
};

const loadConfig = (env = process.env) => {
  const nodeEnv = String(env.NODE_ENV || "development").trim() || "development";
  const rawDbPath = String(env.DB_PATH || "./data/scholarfi.sqlite").trim();

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    port: intFrom(env, "PORT", 4000, { min: 1, max: 65535 }),
    host: String(env.HOST || "0.0.0.0").trim() || "0.0.0.0",
    logLevel: String(env.LOG_LEVEL || "info").trim().toLowerCase(),
    corsOrigin: corsFrom(env),
    dbPath: rawDbPath === ":memory:" ? rawDbPath : path.resolve(rawDbPath),
    signatureMaxAgeMs: numberFrom(env, "SIGNATURE_MAX_AGE_MS", 300000, { min: 1000 }),
    rateLimitWrites: intFrom(env, "RATE_LIMIT_WRITES", 120, { min: 1 }),
    rateLimitWindowMs: intFrom(env, "RATE_LIMIT_WINDOW_MS", 900000, { min: 1000 }),
    trustProxy: boolFrom(env, "TRUST_PROXY", false),
  };
};

module.exports = { loadConfig };
