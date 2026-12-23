"use strict";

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

const BOOLEAN_VALUES = {
  "1": true,
  true: true,
  yes: true,
  on: true,
  "0": false,
  false: false,
  no: false,
  off: false,
};

const boolFrom = (env, name, fallback) => {
  const raw = String(env[name] ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (!(raw in BOOLEAN_VALUES)) throw new Error(`${name} must be true or false.`);
  return BOOLEAN_VALUES[raw];
};

const corsFrom = (env, isProduction) => {
  const raw = String(env.CORS_ORIGIN ?? "").trim();
  if (!raw) {
    if (isProduction) throw new Error("CORS_ORIGIN must be set in production.");
    return "http://localhost:3000";
  }
  const list = raw.split(",").map((item) => item.trim()).filter(Boolean);
  if (!list.length) throw new Error("CORS_ORIGIN must contain at least one origin.");
  if (isProduction && list.includes("*")) {
    throw new Error("CORS_ORIGIN cannot be a wildcard in production.");
  }
  if (isProduction) {
    const insecure = list.filter(
      (origin) => !origin.startsWith("https://") &&
        !origin.startsWith("http://localhost:") &&
        !origin.startsWith("http://127.0.0.1:")
    );
    if (insecure.length) throw new Error("CORS_ORIGIN must use HTTPS in production (localhost is allowed).");
  }
  return list.length === 1 ? list[0] : list;
};

const SEPOLIA_CONTRACTS = {
  registry: "0xbefCE89ad1364ca341b166d136e973a3C6025009",
  pitch: "0x767C7bBBA4AB2aC2f01E53c3Fb9A9bdb7861aA71",
  funding: "0x96f2980ccb7a76157bC5cb65DAfB2392Bf3A79b5",
};

const contractsFrom = (env, chainId) => {
  const contracts = Object.fromEntries(
    Object.entries(SEPOLIA_CONTRACTS).map(([key, fallback]) => [
      key,
      String(env[`REACT_APP_${key.toUpperCase()}_CONTRACT`] || env[`${key.toUpperCase()}_CONTRACT`] || "").trim() ||
        (chainId === 11142220 ? fallback : ""),
    ])
  );
  if (contracts.registry && !/^0x[a-fA-F0-9]{40}$/.test(contracts.registry)) {
    throw new Error("REGISTRY_CONTRACT must be a valid address.");
  }
  if (contracts.pitch && !/^0x[a-fA-F0-9]{40}$/.test(contracts.pitch)) {
    throw new Error("PITCH_CONTRACT must be a valid address.");
  }
  if (contracts.funding && !/^0x[a-fA-F0-9]{40}$/.test(contracts.funding)) {
    throw new Error("FUNDING_CONTRACT must be a valid address.");
  }
  return contracts;
};

const loadConfig = (env = process.env) => {
  const nodeEnv = String(env.NODE_ENV || "development").trim().toLowerCase() || "development";
  const isProduction = nodeEnv === "production";
  const databaseUrl = String(env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/scholarfi").trim();
  if (isProduction && !env.DATABASE_URL) throw new Error("DATABASE_URL must be set in production.");
  if (isProduction && !/[?&]sslmode=(require|verify-full)(?:&|$)/i.test(databaseUrl)) {
    throw new Error("DATABASE_URL must include sslmode=require or sslmode=verify-full in production.");
  }
  const chainId = intFrom(env, "CHAIN_ID", 11142220, { min: 1 });
  const defaultRpcUrl = chainId === 42220 ? "https://forno.celo.org" : "https://forno.celo-sepolia.celo-testnet.org";

  const databaseSsl = boolFrom(env, "DATABASE_SSL", false);
  const requireChainProof = boolFrom(env, "REQUIRE_CHAIN_PROOF", isProduction);
  const requireScopedSignature = boolFrom(env, "REQUIRE_SCOPED_SIGNATURE", isProduction);
  const allowInsecureDev = boolFrom(env, "ALLOW_INSECURE_DEV", false);
  if (isProduction && !allowInsecureDev && (!requireChainProof || !requireScopedSignature)) {
    throw new Error("Production requires scoped signatures and on-chain proof; set ALLOW_INSECURE_DEV=true only for a controlled staging environment.");
  }

  return {
    nodeEnv,
    isProduction,
    port: intFrom(env, "PORT", 4000, { min: 1, max: 65535 }),
    host: String(env.HOST || "0.0.0.0").trim() || "0.0.0.0",
    logLevel: String(env.LOG_LEVEL || "info").trim().toLowerCase(),
    corsOrigin: corsFrom(env, isProduction),
    databaseUrl,
    databaseSsl,
    databaseTls: isProduction || databaseSsl,
    dbPoolMax: intFrom(env, "DB_POOL_MAX", 10, { min: 1, max: 100 }),
    signatureMaxAgeMs: numberFrom(env, "SIGNATURE_MAX_AGE_MS", 300000, { min: 1000 }),
    rateLimitWrites: intFrom(env, "RATE_LIMIT_WRITES", 120, { min: 1 }),
    rateLimitWindowMs: intFrom(env, "RATE_LIMIT_WINDOW_MS", 900000, { min: 1000 }),
    trustProxy: boolFrom(env, "TRUST_PROXY", false),
    chainId,
    rpcUrl: String(env.RPC_URL || defaultRpcUrl).trim() || defaultRpcUrl,
    contracts: contractsFrom(env, chainId),
    requireChainProof,
    requireScopedSignature,
    minConfirmations: intFrom(env, "MIN_CONFIRMATIONS", isProduction ? 3 : 0, { min: 0, max: 1000 }),
  };
};

module.exports = { loadConfig, SEPOLIA_CONTRACTS };
