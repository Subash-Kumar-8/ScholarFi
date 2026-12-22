"use strict";

const crypto = require("node:crypto");
const { utils } = require("ethers");
const { unauthorized } = require("./errors");

const STATEMENT_HEADER = "X-Wallet-Statement";
const FUTURE_TOLERANCE_MS = 30_000;

// ethers accepts multiple encodings of the same signature (short v, uppercase
// hex). Hash a canonical form so one signature cannot be replayed by changing
// its representation.
const canonicalSignatureHash = (signature) => {
  const normalized = utils.joinSignature(utils.splitSignature(signature));
  return crypto.createHash("sha256").update(normalized).digest("hex");
};

// Burn write signatures after validation/proof so a failed request doesn't
// consume a user's signature. Reads are verified but not burned (they carry a
// short expiry and burning them would force a wallet prompt per refresh).
const consumeRequest = async (req) => {
  if (!req.consumeSignature) throw unauthorized("Wallet authentication is required.");
  if (req.signatureConsumed || req.method === "GET" || req.method === "HEAD") return;
  req.signatureConsumed = true;
  if (!(await req.consumeSignature())) {
    throw unauthorized("This signed request has already been used.");
  }
};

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

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        result[key] = canonicalize(value[key]);
        return result;
      }, {});
  }
  return value;
};

const canonicalBody = (body) => JSON.stringify(canonicalize(body ?? {}));
const bodyHash = (body) => utils.keccak256(utils.toUtf8Bytes(canonicalBody(body)));

const parseStatement = (raw) => {
  const statement = decodeStatement(raw);
  const addressMatch = statement.match(/^Address:\s*(0x[a-fA-F0-9]{40})\s*$/m);
  const issuedMatch = statement.match(/^Issued at:\s*(\S+)\s*$/m);
  const methodMatch = statement.match(/^Method:\s*(GET|POST|PUT|PATCH|DELETE)\s*$/m);
  const pathMatch = statement.match(/^Path:\s*(\/\S*)\s*$/m);
  const bodyMatch = statement.match(/^Body:\s*(0x[a-fA-F0-9]{64})\s*$/m);

  if (!statement.startsWith("ScholarFi request") || !addressMatch || !issuedMatch) {
    throw unauthorized("Malformed wallet statement.");
  }
  const issuedAt = Date.parse(issuedMatch[1]);
  if (!Number.isFinite(issuedAt)) throw unauthorized("Invalid statement timestamp.");

  return {
    statement,
    address: addressMatch[1],
    issuedAt,
    method: methodMatch?.[1],
    path: pathMatch?.[1],
    bodyHash: bodyMatch?.[1],
  };
};

const createWalletAuth = ({
  store,
  maxAgeMs = 300_000,
  now = () => Date.now(),
  requireScopedSignature = false,
}) => async (req, res, next) => {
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

    const scoped = Boolean(parsed.method && parsed.path && parsed.bodyHash);
    if (requireScopedSignature && !scoped) {
      throw unauthorized("This signature is missing its request scope.");
    }
    if (scoped) {
      const expectedPath = req.path || "/";
      if (
        parsed.method !== req.method ||
        parsed.path !== expectedPath ||
        parsed.bodyHash !== bodyHash(req.body)
      ) {
        throw unauthorized("This signature is not valid for this request.");
      }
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

    let signatureHash;
    try {
      signatureHash = canonicalSignatureHash(signature);
    } catch (error) {
      throw unauthorized("Invalid wallet signature.");
    }

    req.wallet = wallet;
    req.signatureConsumed = false;
    req.consumeSignature = () => store.consumeSignature(signatureHash, parsed.issuedAt + maxAgeMs);
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createWalletAuth,
  consumeRequest,
  parseStatement,
  decodeStatement,
  canonicalBody,
  bodyHash,
};
