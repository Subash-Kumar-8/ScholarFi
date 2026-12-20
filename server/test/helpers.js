"use strict";

const { Wallet } = require("ethers");
const { createApp } = require("../src/app");
const { loadConfig } = require("../src/config");
const { createDb } = require("../src/db");

const scholar = new Wallet(`0x${"1".repeat(64)}`);
const investor = new Wallet(`0x${"2".repeat(64)}`);
const stranger = new Wallet(`0x${"3".repeat(64)}`);

const makeApp = () => {
  const db = createDb(":memory:");
  const config = {
    ...loadConfig({}),
    corsOrigin: "*",
    signatureMaxAgeMs: 300_000,
    rateLimitWrites: 1000,
    rateLimitWindowMs: 900_000,
  };
  return { app: createApp({ db, config }), db };
};

const signHeaders = async (wallet, { issuedAt, address = wallet.address, statement: override } = {}) => {
  const issued = issuedAt || new Date().toISOString();
  const statement = override || `ScholarFi request\nAddress: ${address}\nIssued at: ${issued}`;
  const signature = await wallet.signMessage(statement);
  return {
    "X-Wallet-Address": address,
    "X-Wallet-Signature": signature,
    "X-Wallet-Statement": Buffer.from(statement).toString("base64"),
  };
};

const asBodyAddress = (wallet) => wallet.address.toLowerCase();

module.exports = { makeApp, signHeaders, asBodyAddress, scholar, investor, stranger };
