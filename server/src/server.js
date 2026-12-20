"use strict";

const { createApp } = require("./app");
const { loadConfig } = require("./config");
const { createDb } = require("./db");
const { createLogger } = require("./logger");
const { version } = require("../package.json");

const config = loadConfig();
const logger = createLogger(config.logLevel);
const db = createDb(config.dbPath);
const app = createApp({ db, config, version });

const server = app.listen(config.port, config.host, () => {
  logger.info("ScholarFi API listening", {
    host: config.host,
    port: config.port,
    env: config.nodeEnv,
    db: config.dbPath,
  });
});

const shutdown = (signal) => {
  logger.info("Shutting down", { signal });
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
