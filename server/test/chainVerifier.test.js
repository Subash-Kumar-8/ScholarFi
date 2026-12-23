"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { Wallet, utils } = require("ethers");
const { createChainVerifier } = require("../src/chainVerifier");
const { SEPOLIA_CONTRACTS } = require("../src/config");

const wallet = new Wallet(`0x${"1".repeat(64)}`);
const config = { chainId: 11142220, contracts: SEPOLIA_CONTRACTS };

const PITCH_EVENT =
  "event ProjectPitched(uint256 indexed id, string name, string description, string githubLink, address indexed owner, uint256 timestamp)";
const FUNDING_EVENT = "event ProjectFunded(uint256 indexed projectId, address indexed funder, uint256 amount)";
const REGISTRY_EVENT = "event UserRegistered(address user)";
const REGISTRY_READ = "function isUserRegistered(address user) view returns (bool)";
const PITCH_READ = "function projectCount() view returns (uint256)";
const FUNDING_READ = "function pitch() view returns (address)";

const CALL_IFACES = {
  registered: new utils.Interface([REGISTRY_READ]),
  projectCount: new utils.Interface([PITCH_READ]),
  pitch: new utils.Interface([FUNDING_READ]),
};

const encodedLog = (signature, values, to) => {
  const iface = new utils.Interface([signature]);
  const event = iface.getEvent(Object.keys(iface.events)[0]);
  const encoded = iface.encodeEventLog(event, values);
  return {
    address: to,
    topics: encoded.topics,
    data: encoded.data,
  };
};

const makeProvider = ({
  to,
  logs = [],
  registered = true,
  chainId = 11142220,
  status = 1,
  connectedPitch = SEPOLIA_CONTRACTS.pitch,
  projectCount = 5,
  wait,
}) => {
  const receipt = {
    status,
    from: wallet.address,
    to,
    blockNumber: 123,
    logs,
  };

  return {
    getTransaction: async () => ({ from: wallet.address, to, chainId, wait }),
    getTransactionReceipt: async () => receipt,
    getNetwork: async () => ({ chainId }),
    getBlockNumber: async () => 130,
    call: async ({ data }) => {
      const selector = String(data || "").slice(0, 10);

      if (selector === CALL_IFACES.registered.getSighash("isUserRegistered")) {
        return CALL_IFACES.registered.encodeFunctionResult("isUserRegistered", [registered]);
      }
      if (selector === CALL_IFACES.pitch.getSighash("pitch")) {
        return CALL_IFACES.pitch.encodeFunctionResult("pitch", [connectedPitch]);
      }
      if (selector === CALL_IFACES.projectCount.getSighash("projectCount")) {
        return CALL_IFACES.projectCount.encodeFunctionResult("projectCount", [projectCount]);
      }

      throw new Error(`Unexpected contract call: ${selector}`);
    },
  };
};

const REGISTRATION_LOGS = [
  encodedLog(REGISTRY_EVENT, [wallet.address], SEPOLIA_CONTRACTS.registry),
];

test("project proof parses the on-chain pitch and returns its 1-based id", async () => {
  const body = {
    name: "Open Climate Data",
    description: "A public dataset for climate research.",
    githubLink: "https://github.com/example/climate",
  };
  const logs = [
    encodedLog(
      PITCH_EVENT,
      [4, body.name, body.description, body.githubLink, wallet.address, 1234],
      SEPOLIA_CONTRACTS.pitch
    ),
  ];
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.pitch, logs }),
  });

  const proof = await verifier.verify("project", {
    txHash: `0x${"a".repeat(64)}`,
    wallet: wallet.address,
    body,
  });
  assert.deepEqual(proof, { chainProjectId: 4 });
});

test("project proof rejects metadata that differs from the chain event", async () => {
  const logs = [
    encodedLog(
      PITCH_EVENT,
      [1, "Different name", "Description", "", wallet.address, 1234],
      SEPOLIA_CONTRACTS.pitch
    ),
  ];
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.pitch, logs }),
  });

  await assert.rejects(
    verifier.verify("project", {
      txHash: `0x${"b".repeat(64)}`,
      wallet: wallet.address,
      body: { name: "Expected", description: "Description", githubLink: "" },
    }),
    /does not match/i
  );
});

test("project proof rejects on-chain ids beyond the database integer range", async () => {
  const body = {
    name: "Open Climate Data",
    description: "A public dataset for climate research.",
    githubLink: "https://github.com/example/climate",
  };
  const logs = [
    encodedLog(
      PITCH_EVENT,
      [String(Number.MAX_SAFE_INTEGER + 1), body.name, body.description, body.githubLink, wallet.address, 1234],
      SEPOLIA_CONTRACTS.pitch
    ),
  ];
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.pitch, logs }),
  });

  await assert.rejects(
    verifier.verify("project", {
      txHash: `0x${"1".repeat(64)}`,
      wallet: wallet.address,
      body,
    }),
    /exceeds the supported database ID range/i
  );
});

test("investment proof checks the project id, funder and exact wei amount", async () => {
  const logs = [
    encodedLog(
      FUNDING_EVENT,
      [2, wallet.address, utils.parseEther("0.5")],
      SEPOLIA_CONTRACTS.funding
    ),
  ];
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.funding, logs }),
  });

  const proof = await verifier.verify("investment", {
    txHash: `0x${"c".repeat(64)}`,
    wallet: wallet.address,
    body: { projectId: 2, amount: 0.5 },
  });
  assert.deepEqual(proof, {
    projectId: "2",
    investor: wallet.address,
    amountWei: utils.parseEther("0.5").toString(),
  });

  await assert.rejects(
    verifier.verify("investment", {
      txHash: `0x${"d".repeat(64)}`,
      wallet: wallet.address,
      body: { projectId: 2, amount: 0.6 },
    }),
    /does not match/i
  );
});

test("investment proof rejects a funding contract wired to another pitch contract", async () => {
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.funding,
      connectedPitch: wallet.address,
    }),
  });

  await assert.rejects(
    verifier.verify("investment", {
      txHash: `0x${"2".repeat(64)}`,
      wallet: wallet.address,
      body: { projectId: 2, amount: 0.5 },
    }),
    /unexpected pitch contract/i
  );
});

test("registry proof checks on-chain registration state", async () => {
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      logs: REGISTRATION_LOGS,
    }),
  });
  await verifier.verify("user", { txHash: `0x${"e".repeat(64)}`, wallet: wallet.address });

  const notRegistered = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      logs: REGISTRATION_LOGS,
      registered: false,
    }),
  });
  await assert.rejects(
    notRegistered.verify("user", { txHash: `0x${"f".repeat(64)}`, wallet: wallet.address }),
    /not registered/i
  );
});

test("proof rejects receipts from the wrong contract or a reverted transaction", async () => {
  const wrongContract = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.registry }),
  });
  await assert.rejects(
    wrongContract.verify("project", {
      txHash: `0x${"0".repeat(64)}`,
      wallet: wallet.address,
      body: { name: "x", description: "y", githubLink: "" },
    }),
    /wrong contract/i
  );

  const reverted = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.pitch, status: 0 }),
  });
  await assert.rejects(
    reverted.verify("project", {
      txHash: `0x${"9".repeat(64)}`,
      wallet: wallet.address,
      body: { name: "x", description: "y", githubLink: "" },
    }),
    /transaction failed/i
  );
});

test("registry proof accepts an idempotent re-registration with no UserRegistered event", async () => {
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.registry, logs: [] }),
  });

  await verifier.verify("user", {
    txHash: `0x${"3".repeat(64)}`,
    wallet: wallet.address,
  });
});

test("registry proof rejects missing on-chain registration even when events are absent", async () => {
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      logs: [],
      registered: false,
    }),
  });

  await assert.rejects(
    verifier.verify("user", {
      txHash: `0x${"4".repeat(64)}`,
      wallet: wallet.address,
    }),
    /not registered on-chain/i
  );
});

test("registry proof rejects a registration event for another wallet or multiple events", async () => {
  const other = new Wallet(`0x${"5".repeat(64)}`);
  const mismatched = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      logs: [
        encodedLog(REGISTRY_EVENT, [other.address], SEPOLIA_CONTRACTS.registry),
      ],
    }),
  });
  await assert.rejects(
    mismatched.verify("user", {
      txHash: `0x${"6".repeat(64)}`,
      wallet: wallet.address,
    }),
    /event does not belong to the connected wallet/i
  );

  const duplicated = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      logs: [
        ...REGISTRATION_LOGS,
        ...REGISTRATION_LOGS,
      ],
    }),
  });
  await assert.rejects(
    duplicated.verify("user", {
      txHash: `0x${"7".repeat(64)}`,
      wallet: wallet.address,
    }),
    /multiple UserRegistered events/i
  );
});

test("registry proof enforces tx hash, chain, sender, contract, status and receipt wait", async () => {
  const verifier = createChainVerifier({
    config,
    provider: makeProvider({ to: SEPOLIA_CONTRACTS.registry, logs: [] }),
  });

  await assert.rejects(
    verifier.verify("user", { txHash: "not-a-hash", wallet: wallet.address }),
    /Invalid transaction hash/i
  );

  const wrongChain = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      chainId: 42220,
    }),
  });
  await assert.rejects(
    wrongChain.verify("user", {
      txHash: `0x${"8".repeat(64)}`,
      wallet: wallet.address,
    }),
    /different network|does not match/i
  );

  const failed = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      status: 0,
    }),
  });
  await assert.rejects(
    failed.verify("user", {
      txHash: `0x${"1".repeat(63)}1`,
      wallet: wallet.address,
    }),
    /transaction failed/i
  );

  // ethers v5 TransactionResponse.wait() throws on a reverted receipt;
  // verification should still surface a clear failure error.
  const revertedWait = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      status: 0,
      wait: async () => {
        const error = new Error("transaction failed");
        error.code = "CALL_EXCEPTION";
        throw error;
      },
    }),
  });
  await assert.rejects(
    revertedWait.verify("user", {
      txHash: `0x${"2".repeat(64)}`,
      wallet: wallet.address,
    }),
    /transaction failed/i
  );

  const awaitingReceipt = createChainVerifier({
    config,
    provider: makeProvider({
      to: SEPOLIA_CONTRACTS.registry,
      wait: async () => ({
        status: 1,
        from: wallet.address,
        to: SEPOLIA_CONTRACTS.registry,
        blockNumber: 123,
        logs: [],
      }),
    }),
  });
  await awaitingReceipt.verify("user", {
    txHash: `0x${"a".repeat(64)}`,
    wallet: wallet.address,
  });
});
