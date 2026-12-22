"use strict";

const path = require("node:path");
// `neon init` writes DATABASE_URL and friends to the repo-root .env.local.
// Explicit process env still takes precedence over this file.
require("dotenv").config({ path: path.resolve(__dirname, "..", "..", ".env.local") });
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const { ethers } = require("ethers");
const { createApp } = require("./app");
const { createChainVerifier } = require("./chainVerifier");
const { loadConfig } = require("./config");
const { createDb } = require("./db");
const { createLogger } = require("./logger");
const { version } = require("../package.json");

const main = async () => {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const db = await createDb(config);

  const provider = config.requireChainProof
    ? new ethers.providers.JsonRpcProvider(config.rpcUrl)
    : null;
  const verifier = provider ? createChainVerifier({ config, provider }) : null;

  const app = createApp({ db, config, version, verifier });

  const server = app.listen(config.port, config.host, () => {
    logger.info("ScholarFi API listening", {
      host: config.host,
      port: config.port,
      env: config.nodeEnv,
      databaseConfigured: true,
      databaseTls: config.databaseTls,
      chainId: config.chainId,
      chainProof: config.requireChainProof,
      scopedSignatures: config.requireScopedSignature,
    });
  });

  const shutdown = (signal) => {
    logger.info("Shutting down", { signal });
    server.close(async () => {
      await db.end();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

main().catch((error) => {
  console.error("[scholarfi-api] startup failed", error);
  process.exit(1);
});
