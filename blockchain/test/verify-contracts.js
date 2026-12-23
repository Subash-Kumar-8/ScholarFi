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

    // Deployment ABI copies must agree with each other and contain every
    // member of the compiled source ABI. A deployed contract compiled from an
    // older source can legitimately expose extra legacy functions (for example
    // ownerWithdraw) until it is redeployed from the current source.
    const deploymentAbis = [
      jsAbiMembers(path.join(root, "blockchain", "abis", `${name}.js`)),
      jsAbiMembers(path.join(root, "scholarfi", "src", "Contract", "deployment", "abis", `${name}.js`)),
    ];
    assert.deepEqual(
      normalize(deploymentAbis[1]),
      normalize(deploymentAbis[0]),
      `frontend deployment ABI for ${name} differs from blockchain/abis/`
    );
    for (const item of normalize(expected)) {
      assert.ok(
        normalize(deploymentAbis[0]).includes(item),
        `deployment ABI for ${name} is missing compiled ABI member ${item}`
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

test("funding deployment address is consistent across blockchain, frontend and backend", () => {
  const readAddress = (file) => {
    const match = fs.readFileSync(file, "utf8").match(/0x[a-fA-F0-9]{40}/);
    assert.ok(match, `No address found in ${path.relative(root, file)}`);
    return match[0].toLowerCase();
  };

  const canonical = readAddress(path.join(root, "blockchain", "addresses", "ScholarFiFunding.js"));
  assert.equal(
    readAddress(path.join(root, "scholarfi", "src", "Contract", "deployment", "addresses", "ScholarFiFunding.js")),
    canonical
  );
  const serverConfig = fs.readFileSync(path.join(root, "server", "src", "config.js"), "utf8");
  const fundingLine = serverConfig.match(/funding:\s*"(0x[a-fA-F0-9]{40})"/);
  assert.ok(fundingLine, "SEPOLIA_CONTRACTS.funding not found in server/src/config.js");
  assert.equal(fundingLine[1].toLowerCase(), canonical);
});

test("registry keeps idempotent registration and legacy signup carries the privacy warning", () => {
  const registry = fs.readFileSync(path.join(contractsDir, "ScholarFiRegistry.sol"), "utf8");
  const signup = fs.readFileSync(path.join(contractsDir, "ScholarFiSignup.sol"), "utf8");

  assert.match(registry, /emit UserRegistered\(msg\.sender\);/);
  assert.match(registry, /function isUserRegistered\(address user\)/);
  assert.match(signup, /WARNING: PUBLIC PERSONAL DATA/);
  assert.match(signup, /NEVER put real names, real email addresses/);
});
