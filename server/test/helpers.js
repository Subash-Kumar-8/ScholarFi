"use strict";

const { Wallet } = require("ethers");
const { newDb } = require("pg-mem");
const { createApp } = require("../src/app");
const { bodyHash } = require("../src/auth");
const { applyMigrations } = require("../src/db");
const { loadConfig } = require("../src/config");

const scholar = new Wallet(`0x${"1".repeat(64)}`);
const investor = new Wallet(`0x${"2".repeat(64)}`);
const stranger = new Wallet(`0x${"3".repeat(64)}`);

const makeApp = async ({ config: configOverrides = {}, verifier } = {}) => {
  const memory = newDb({ autoCreateForeignKeyIndices: true });
  // pg-mem lacks sequence helpers used by Postgres startup and explicit-ID inserts.
  memory.public.registerFunction({
    name: "pg_get_serial_sequence",
    args: ["text", "text"],
    returns: "text",
    implementation: (table, column) => `${table}_${column}_seq`,
  });
  memory.public.registerFunction({
    name: "setval",
    args: ["text", "bigint", "boolean"],
    returns: "bigint",
    implementation: () => 1,
  });
  const { Pool } = memory.adapters.createPg();
  const db = new Pool();
  await applyMigrations(db);

  const config = {
    ...loadConfig({}),
    corsOrigin: "*",
    signatureMaxAgeMs: 300_000,
    rateLimitWrites: 1000,
    rateLimitWindowMs: 900_000,
    ...configOverrides,
  };
  return {
    app: createApp({ db, config, verifier }),
    db,
    close: () => db.end(),
  };
};

const signHeaders = async (wallet, { issuedAt, address = wallet.address, statement: override, scope } = {}) => {
  const issued = issuedAt || new Date().toISOString();
  const lines = ["ScholarFi request", `Address: ${address}`];
  if (scope) {
    lines.push(
      `Method: ${scope.method}`,
      `Path: ${scope.path}`,
      `Body: ${bodyHash(scope.body)}`
    );
  }
  lines.push(`Issued at: ${issued}`);
  const statement = override || lines.join("\n");
  const signature = await wallet.signMessage(statement);
  return {
    "X-Wallet-Address": address,
    "X-Wallet-Signature": signature,
    "X-Wallet-Statement": Buffer.from(statement).toString("base64"),
  };
};

const asBodyAddress = (wallet) => wallet.address.toLowerCase();
const txHash = (seed) => `0x${seed.repeat(64).slice(0, 64)}`;

module.exports = {
  makeApp,
  signHeaders,
  asBodyAddress,
  txHash,
  scholar,
  investor,
  stranger,
};
