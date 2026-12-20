"use strict";

const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { createWalletAuth } = require("./auth");
const { createStore } = require("./store");
const { createRouter } = require("./routes");
const { notFoundHandler, errorHandler } = require("./errors");

const createApp = ({ db, config, version = "1.0.0" }) => {
  const store = createStore(db);
  const walletAuth = createWalletAuth({ store, maxAgeMs: config.signatureMaxAgeMs });
  const router = createRouter({ store, walletAuth, version });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy ? 1 : false);

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: [
        "Accept",
        "Content-Type",
        "X-Wallet-Address",
        "X-Wallet-Signature",
        "X-Wallet-Statement",
      ],
      maxAge: 600,
    })
  );
  app.use(express.json({ limit: "64kb" }));

  app.use(
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitWrites,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      skip: (req) => req.method !== "POST",
      message: { error: { code: "RATE_LIMITED", message: "Too many write requests. Try again shortly." } },
    })
  );

  // The frontend calls `${API_BASE_URL}/projects`; also accept an /api prefix
  // so either https://api.example.com or https://example.com/api works.
  app.use(router);
  app.use("/api", router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.locals.store = store;
  return app;
};

module.exports = { createApp };
