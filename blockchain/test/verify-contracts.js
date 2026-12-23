"use strict";

// Solidity compilation / ABI parity checks.
// Run with: node --test blockchain/test/verify-contracts.js
// Requires solc 0.8.26 (Remix's version) via `npm install solc@0.8.26` or by
// pointing SOLC_PATH at a local solc installation. No project dependency is
// added; when solc is unavailable the test is skipped with a clear message.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const contractsDir = path.join(root, "blockchain", "contracts");
const names = [
  "ScholarFiRegistry",
  "ScholarFiPitch",
  "ScholarFiFunding",
  "ScholarFiSignup",
];

const loadSolc = () => {
  const candidates = [process.env.SOLC_PATH, "solc"].filter(Boolean);
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try the next candidate.
    }
  }
  return null;
};

const compile = (solc) => {
  const sources = Object.fromEntries(
    names.map((name) => [
      `${name}.sol`,
      { content: fs.readFileSync(path.join(contractsDir, `${name}.sol`), "utf8") },
    ])
  );

  const output = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: "Solidity",
        sources,
        settings: {
          evmVersion: "cancun",
          outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
        },
      })
    )
  );

  const errors = (output.errors || []).filter((item) => item.severity === "error");
  assert.deepEqual(errors, [], "Solidity compilation failed");
  return output.contracts;
};

const jsAbiMembers = (file) => {
  const source = fs.readFileSync(file, "utf8");
  return JSON.parse(source.slice(source.indexOf("["), source.lastIndexOf("]") + 1));
};

const normalize = (abi) =>
  [...abi].map((item) => JSON.stringify(item)).sort();

test("contracts compile and bundled ABIs match the compiled sources", { skip: !loadSolc() }, () => {
  const compiled = compile(loadSolc());

  for (const name of names) {
    const expected = compiled[`${name}.sol`][name].abi;
    assert.ok(
      compiled[`${name}.sol`][name].evm.bytecode.object.length > 0,
      `${name} must produce bytecode`
    );

    const bundledJson = JSON.parse(
      fs.readFileSync(path.join(contractsDir, `${name}.abi.json`), "utf8")
    );
    assert.deepEqual(
      normalize(bundledJson),
      normalize(expected),
      `${name}.abi.json is out of sync with ${name}.sol`
    );

    for (const jsAbi of [
      path.join(root, "blockchain", "abis", `${name}.js`),
      path.join(root, "scholarfi", "src", "Contract", "deployment", "abis", `${name}.js`),
    ]) {
      assert.deepEqual(
        normalize(jsAbiMembers(jsAbi)),
        normalize(expected),
        `${path.relative(root, jsAbi)} is out of sync with ${name}.sol`
      );
    }
  }
});

test("funding contract removes deployer withdrawal and requires a pitch address", () => {
  const source = fs.readFileSync(path.join(contractsDir, "ScholarFiFunding.sol"), "utf8");
  const abi = JSON.parse(
    fs.readFileSync(path.join(contractsDir, "ScholarFiFunding.abi.json"), "utf8")
  );
  const namesInAbi = abi.map((item) => item.name).filter(Boolean);

  assert.equal(namesInAbi.includes("ownerWithdraw"), false);
  assert.equal(namesInAbi.includes("withdraw"), true);
  assert.equal(namesInAbi.includes("getContribution"), true);
  assert.match(source, /require\(_pitchAddress != address\(0\)/);
  assert.match(source, /revert\("ScholarFiFunding: unable to query pitch contract"\)/);
  assert.match(source, /Lifetime CELO pledged by `_funder`/);
  assert.doesNotMatch(source, /fallback to the deployer/i);
});

test("registry keeps idempotent registration and legacy signup carries the privacy warning", () => {
  const registry = fs.readFileSync(path.join(contractsDir, "ScholarFiRegistry.sol"), "utf8");
  const signup = fs.readFileSync(path.join(contractsDir, "ScholarFiSignup.sol"), "utf8");

  assert.match(registry, /emit UserRegistered\(msg\.sender\);/);
  assert.match(registry, /function isUserRegistered\(address user\)/);
  assert.match(signup, /WARNING: PUBLIC PERSONAL DATA/);
  assert.match(signup, /NEVER put real names, real email addresses/);
});
