"use strict";

const { utils } = require("ethers");
const { badRequest } = require("./errors");

const REGISTRY_ABI = [
  "event UserRegistered(address user)",
  "function isUserRegistered(address user) view returns (bool)",
];
const PITCH_ABI = [
  "event ProjectPitched(uint256 indexed id, string name, string description, string githubLink, address indexed owner, uint256 timestamp)",
];
const FUNDING_ABI = [
  "event ProjectFunded(uint256 indexed projectId, address indexed funder, uint256 amount)",
];

const sameAddress = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();

const findEvent = (iface, receipt, name, contract) => {
  for (const log of receipt.logs || []) {
    if (contract && !sameAddress(log.address, contract)) continue;
    try {
      const parsed = iface.parseLog(log);
      if (parsed?.name === name) return parsed.args;
    } catch (error) {
      // Logs with an unrelated topic are expected; ignore them.
    }
  }
  return null;
};

const createChainVerifier = ({ config, provider }) => {
  const ifaces = {
    registry: new utils.Interface(REGISTRY_ABI),
    pitch: new utils.Interface(PITCH_ABI),
    funding: new utils.Interface(FUNDING_ABI),
  };

  const verifyReceipt = async (kind, { txHash, wallet }) => {
    const contract = config.contracts[kind];
    if (!contract) throw badRequest(`The ${kind} contract is not configured on this network.`);

    const [transaction, receipt, network] = await Promise.all([
      provider.getTransaction(txHash),
      provider.getTransactionReceipt(txHash),
      provider.getNetwork(),
    ]);

    if (!transaction || !receipt || receipt.status !== 1) {
      throw badRequest("The on-chain transaction was not found or was not successful.");
    }
    if (network.chainId !== config.chainId) {
      throw badRequest("The transaction is from a different network.");
    }
    if (!sameAddress(receipt.to, contract)) {
      throw badRequest("The transaction was sent to the wrong contract.");
    }
    if (!sameAddress(receipt.from, wallet) || !sameAddress(transaction.from, wallet)) {
      throw badRequest("The transaction was not sent by the connected wallet.");
    }

    const required = config.minConfirmations || 0;
    if (required > 0) {
      const latestBlock = await provider.getBlockNumber();
      if (latestBlock - receipt.blockNumber + 1 < required) {
        throw badRequest(`The transaction needs ${required} confirmations before it can be recorded.`);
      }
    }
    return receipt;
  };

  const verifyUser = async ({ txHash, wallet }) => {
    const receipt = await verifyReceipt("registry", { txHash, wallet });
    const data = ifaces.registry.encodeFunctionData("isUserRegistered", [wallet]);
    const result = await provider.call(
      { to: config.contracts.registry, data },
      receipt.blockNumber
    );
    const [registered] = ifaces.registry.decodeFunctionResult("isUserRegistered", result);
    if (!registered) throw badRequest("The wallet is not registered on-chain.");
    return {};
  };

  const verifyProject = async ({ txHash, wallet, body }) => {
    const receipt = await verifyReceipt("pitch", { txHash, wallet });
    const event = findEvent(ifaces.pitch, receipt, "ProjectPitched", config.contracts.pitch);
    if (!event) throw badRequest("The transaction did not pitch a project.");
    if (
      !sameAddress(event.owner, wallet) ||
      event.name !== body.name ||
      event.description !== body.description ||
      event.githubLink !== body.githubLink
    ) {
      throw badRequest("The on-chain pitch does not match this request.");
    }
    return { chainProjectId: Number(event.id.toString()) };
  };

  const verifyInvestment = async ({ txHash, wallet, body }) => {
    const receipt = await verifyReceipt("funding", { txHash, wallet });
    const event = findEvent(ifaces.funding, receipt, "ProjectFunded", config.contracts.funding);
    if (!event) throw badRequest("The transaction did not fund a project.");
    let expectedWei;
    try {
      expectedWei = utils.parseEther(String(body.amount));
    } catch (error) {
      throw badRequest("Invalid funding amount.");
    }
    if (
      event.projectId.toString() !== String(body.projectId) ||
      !sameAddress(event.funder, wallet) ||
      event.amount.toString() !== expectedWei.toString()
    ) {
      throw badRequest("The on-chain pledge does not match this request.");
    }
    return {};
  };

  const verify = async (kind, request) => {
    if (kind === "user") return verifyUser(request);
    if (kind === "project") return verifyProject(request);
    if (kind === "investment") return verifyInvestment(request);
    throw badRequest("Unknown proof type.");
  };

  return { verify, ifaces };
};

module.exports = { createChainVerifier };
