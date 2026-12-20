"use strict";

const crypto = require("node:crypto");
const { utils } = require("ethers");
const { unauthorized } = require("./errors");

const STATEMENT_HEADER = "X-Wallet-Statement";
const FUTURE_TOLERANCE_MS = 60_000;

// Browsers reject raw newlines in header values, so the frontend sends the
// statement base64-encoded. Plain text is still accepted for API clients.
const decodeStatement = (raw) => {
  const value = String(raw || "").trim();
  if (!value) throw unauthorized("Missing wallet statement.");
  if (/^[A-Za-z0-9+/=]+$/.test(value) && value.length % 4 === 0) {
    const decoded = Buffer.from(value, "base64").toString("utf8");
    if (decoded.startsWith("ScholarFi request")) return decoded;
  }
  return value;
};

const parseStatement = (raw) => {
  const statement = decodeStatement(raw);
  const addressMatch = statement.match(/^Address:\s*(0x[a-fA-F0-9]{40})\s*$/m);
  const issuedMatch = statement.match(/^Issued at:\s*(\S+)\s*$/m);

  if (!statement.startsWith("ScholarFi request") || !addressMatch || !issuedMatch) {
    throw unauthorized("Malformed wallet statement.");
  }
  const issuedAt = Date.parse(issuedMatch[1]);
  if (!Number.isFinite(issuedAt)) throw unauthorized("Invalid statement timestamp.");

  return { statement, address: addressMatch[1], issuedAt };
};

const createWalletAuth = ({ store, maxAgeMs = 300_000, now = () => Date.now() }) => async (req, res, next) => {
  try {
    const headerAddress = req.get("X-Wallet-Address");
    const signature = req.get("X-Wallet-Signature");
    const statementHeader = req.get(STATEMENT_HEADER);

    if (!headerAddress || !signature || !statementHeader) {
      throw unauthorized("Connect your wallet and sign this request to continue.");
    }

    const parsed = parseStatement(statementHeader);

    let wallet;
    let statementAddress;
    try {
      wallet = utils.getAddress(headerAddress).toLowerCase();
      statementAddress = utils.getAddress(parsed.address).toLowerCase();
    } catch (error) {
      throw unauthorized("Invalid wallet address.");
    }
    if (wallet !== statementAddress) {
      throw unauthorized("The wallet address does not match the signed statement.");
    }

    const age = now() - parsed.issuedAt;
    if (age > maxAgeMs || age < -FUTURE_TOLERANCE_MS) {
      throw unauthorized("This signed request has expired.");
    }

    let recovered;
    try {
      recovered = utils.verifyMessage(parsed.statement, signature);
    } catch (error) {
      throw unauthorized("Invalid wallet signature.");
    }
    if (recovered.toLowerCase() !== wallet.toLowerCase()) {
      throw unauthorized("The signature was not produced by the active wallet.");
    }

    const signatureHash = crypto.createHash("sha256").update(signature).digest("hex");
    if (!store.consumeSignature(signatureHash, parsed.issuedAt + maxAgeMs)) {
      throw unauthorized("This signed request has already been used.");
    }

    req.wallet = wallet;
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = { createWalletAuth, parseStatement, decodeStatement };
