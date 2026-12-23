
"use strict";

const { utils, BigNumber } = require("ethers");
const { badRequest, unavailable } = require("./errors");

const REGISTRY_ABI = [
  "event UserRegistered(address user)",
  "function isUserRegistered(address user) view returns (bool)",
];

const PITCH_ABI = [
  "event ProjectPitched(uint256 indexed id, string name, string description, string githubLink, address indexed owner, uint256 timestamp)",
  "function projectCount() view returns (uint256)",
];

const FUNDING_ABI = [
  "event ProjectFunded(uint256 indexed projectId, address indexed funder, uint256 amount)",
  "function pitch() view returns (address)",
];

const CONTRACT_KEY = {
  user: "registry",
  project: "pitch",
  investment: "funding",
};

const sameAddress = (a, b) =>
  Boolean(a && b) &&
  String(a).toLowerCase() === String(b).toLowerCase();

const validTxHash = (value) =>
  typeof value === "string" && /^0x[a-fA-F0-9]{64}$/.test(value);

const findEvents = (iface, receipt, name, contract) => {
  const matches = [];

  for (const log of receipt.logs || []) {
    if (contract && !sameAddress(log.address, contract)) {
      continue;
    }

    try {
      const parsed = iface.parseLog(log);

      if (parsed && parsed.name === name) {
        matches.push(parsed.args);
      }
    } catch {
      // Ignore unrelated logs.
    }
  }

  return matches;
};

const findSingleEvent = (iface, receipt, name, contract) => {
  const events = findEvents(iface, receipt, name, contract);

  if (events.length !== 1) {
    throw badRequest(
      events.length === 0
        ? `The transaction did not emit the expected ${name} event.`
        : `The transaction emitted multiple ${name} events.`
    );
  }

  return events[0];
};

const createChainVerifier = ({ config, provider }) => {
  if (!config || !provider) {
    throw new Error("Chain verifier requires config and provider.");
  }

  const ifaces = {
    registry: new utils.Interface(REGISTRY_ABI),
    pitch: new utils.Interface(PITCH_ABI),
    funding: new utils.Interface(FUNDING_ABI),
  };

  const verifyReceipt = async (kind, { txHash, wallet }) => {
    const contractKey = CONTRACT_KEY[kind];
    const contract = contractKey
      ? config.contracts?.[contractKey]
      : null;

    if (!contract) {
      throw badRequest(
        `The ${kind} contract is not configured on this network.`
      );
    }

    if (!utils.isAddress(contract)) {
      throw new Error(`Invalid configured ${contractKey} contract address.`);
    }

    if (!validTxHash(txHash)) {
      throw badRequest("Invalid transaction hash.");
    }

    if (!utils.isAddress(wallet)) {
      throw badRequest("Invalid wallet address.");
    }

    let transaction;
    let receipt;
    let network;

    try {
      [transaction, receipt, network] = await Promise.all([
        provider.getTransaction(txHash),
        provider.getTransactionReceipt(txHash),
        provider.getNetwork(),
      ]);

      // Wait on the transaction's receipt handler when ethers provides one,
      // so a transaction that is mined but not fully indexed is still settled.
      if (transaction && typeof transaction.wait === "function") {
        try {
          receipt = (await transaction.wait()) || receipt;
        } catch (error) {
          // ethers v5 throws when a mined transaction reverted. Keep the
          // original receipt so the explicit status check below returns a
          // clear "transaction failed" error instead of a generic RPC error.
          if (!receipt) throw error;
        }
      }
    } catch (error) {
      throw unavailable("Unable to verify the blockchain transaction.");
    }

    if (!transaction || !receipt) {
      throw badRequest(
        "The on-chain transaction was not found or is not yet mined."
      );
    }

    if (receipt.status !== 1) {
      throw badRequest("The on-chain transaction failed.");
    }

    if (network.chainId !== config.chainId) {
      throw badRequest("The blockchain network does not match the configured network.");
    }

    if (
      transaction.chainId &&
      Number(transaction.chainId) !== config.chainId
    ) {
      throw badRequest("The transaction belongs to a different network.");
    }

    if (!sameAddress(receipt.to, contract)) {
      throw badRequest("The transaction was sent to the wrong contract.");
    }

    if (
      !sameAddress(receipt.from, wallet) ||
      !sameAddress(transaction.from, wallet)
    ) {
      throw badRequest(
        "The transaction was not sent by the connected wallet."
      );
    }

    const required = config.minConfirmations || 0;

    if (required > 0) {
      const latestBlock = await provider.getBlockNumber();
      const confirmations =
        latestBlock - receipt.blockNumber + 1;

      if (confirmations < required) {
        throw badRequest(
          `The transaction needs ${required} confirmations before it can be recorded.`
        );
      }
    }

    return {
      receipt,
      contract,
    };
  };

  // Verify that the transaction actually registered this wallet.
  // ScholarFiRegistry.register() is idempotent: UserRegistered is emitted only
  // on the first registration. A repeated register() call (for example when a
  // wallet updates its profile or resubmits a prior registration transaction)
  // succeeds with no new event, so the authoritative proof is the registry's
  // isUserRegistered(wallet) state after the transaction succeeds.
  const verifyUser = async ({ txHash, wallet }) => {
    const { receipt, contract } = await verifyReceipt(
      "user",
      { txHash, wallet }
    );

    // A missing UserRegistered event is expected for idempotent
    // re-registration, but any event present must belong to this wallet and
    // there must never be more than one.
    const events = findEvents(
      ifaces.registry,
      receipt,
      "UserRegistered",
      contract
    );

    if (events.length > 1) {
      throw badRequest(
        "The transaction emitted multiple UserRegistered events."
      );
    }

    if (events.length === 1 && !sameAddress(events[0].user, wallet)) {
      throw badRequest(
        "The registration event does not belong to the connected wallet."
      );
    }

    // Confirm registration state at the transaction's block (post-execution).
    try {
      const data = ifaces.registry.encodeFunctionData(
        "isUserRegistered",
        [wallet]
      );

      const result = await provider.call(
        { to: contract, data },
        receipt.blockNumber
      );

      const [registered] =
        ifaces.registry.decodeFunctionResult(
          "isUserRegistered",
          result
        );

      if (!registered) {
        throw badRequest("The wallet is not registered on-chain.");
      }
    } catch (error) {
      if (error.code) throw error;

      throw unavailable(
        "Unable to verify the wallet registration state."
      );
    }

    return {};
  };

  // Verify the emitted project data against the submitted request.
  const verifyProject = async ({ txHash, wallet, body }) => {
    const { receipt, contract } = await verifyReceipt(
      "project",
      { txHash, wallet }
    );

    const event = findSingleEvent(
      ifaces.pitch,
      receipt,
      "ProjectPitched",
      contract
    );

    if (
      !sameAddress(event.owner, wallet) ||
      event.name !== body.name ||
      event.description !== body.description ||
      event.githubLink !== body.githubLink
    ) {
      throw badRequest(
        "The on-chain project does not match this request."
      );
    }

    const chainId = event.id;

    // Your current PostgreSQL store uses a SERIAL integer project ID.
    // Reject IDs that cannot safely be represented by JavaScript.
    // ethers v5's BigNumber.from throws on MAX_SAFE_INTEGER as a number,
    // so compare against its decimal string form.
    const maxSafeId = BigNumber.from(String(Number.MAX_SAFE_INTEGER));

    if (chainId.gt(maxSafeId)) {
      throw badRequest(
        "The on-chain project ID exceeds the supported database ID range."
      );
    }

    return {
      chainProjectId: chainId.toNumber(),
    };
  };

  // Verify the funding contract and the actual funding event.
  const verifyInvestment = async ({ txHash, wallet, body }) => {
    const { receipt, contract } = await verifyReceipt(
      "investment",
      { txHash, wallet }
    );

    // Ensure this funding contract is connected to our configured pitch contract.
    let connectedPitch;

    try {
      const data = ifaces.funding.encodeFunctionData("pitch", []);

      const result = await provider.call(
        { to: contract, data },
        receipt.blockNumber
      );

      [connectedPitch] =
        ifaces.funding.decodeFunctionResult("pitch", result);
    } catch {
      throw badRequest(
        "Unable to verify the funding contract's pitch contract."
      );
    }

    if (!sameAddress(connectedPitch, config.contracts.pitch)) {
      throw badRequest(
        "The funding contract is connected to an unexpected pitch contract."
      );
    }

    const event = findSingleEvent(
      ifaces.funding,
      receipt,
      "ProjectFunded",
      contract
    );

    let expectedWei;

    try {
      expectedWei = utils.parseEther(String(body.amount));
    } catch {
      throw badRequest("Invalid funding amount.");
    }

    if (expectedWei.lte(0)) {
      throw badRequest("Funding amount must be greater than zero.");
    }

    const requestedProjectId = String(body.projectId);

    if (!/^[1-9]\d*$/.test(requestedProjectId)) {
      throw badRequest("Invalid project ID.");
    }

    const projectId = BigNumber.from(requestedProjectId);

    if (
      !event.projectId.eq(projectId) ||
      !sameAddress(event.funder, wallet) ||
      !event.amount.eq(expectedWei)
    ) {
      throw badRequest(
        "The on-chain funding transaction does not match this request."
      );
    }

    // Confirm that the project exists in the configured pitch contract
    // at the block where the funding transaction was mined.
    try {
      const data = ifaces.pitch.encodeFunctionData(
        "projectCount",
        []
      );

      const result = await provider.call(
        { to: config.contracts.pitch, data },
        receipt.blockNumber
      );

      const [count] =
        ifaces.pitch.decodeFunctionResult("projectCount", result);

      if (projectId.gt(count)) {
        throw badRequest(
          "The funded project does not exist on-chain."
        );
      }
    } catch (error) {
      if (error.code) throw error;

      throw unavailable(
        "Unable to verify the funded project's existence."
      );
    }

    return {
      projectId: event.projectId.toString(),
      investor: event.funder,
      amountWei: event.amount.toString(),
    };
  };

  const verify = async (kind, request) => {
    if (kind === "user") return verifyUser(request);
    if (kind === "project") return verifyProject(request);
    if (kind === "investment") return verifyInvestment(request);

    throw badRequest("Unknown proof type.");
  };

  return {
    verify,
    ifaces,
  };
};

module.exports = { createChainVerifier };
