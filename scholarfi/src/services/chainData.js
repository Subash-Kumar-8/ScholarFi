import { ethers } from "ethers";
import { API_BASE_URL, CHAIN_ID, CONTRACT_ADDRESSES } from "../config";
import { getABI } from "../Contract/contract";

export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const requireApi = () => {
  if (!API_BASE_URL) throw new ConfigurationError("REACT_APP_API_BASE_URL is not configured.");
  return API_BASE_URL;
};

const requireContract = (key) => {
  const address = CONTRACT_ADDRESSES[key];
  if (!address) throw new ConfigurationError(`The ${key} contract address is not configured.`);
  return address;
};

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  return [];
};

const walletAuthHeaders = async (address) => {
  if (!window.ethereum) throw new Error("Connect a wallet to sign this request.");
  const provider = new ethers.providers.Web3Provider(window.ethereum);
  const signer = provider.getSigner();
  const signerAddress = await signer.getAddress();
  if (signerAddress.toLowerCase() !== address.toLowerCase()) {
    throw new Error("The connected wallet does not match the active account.");
  }
  const statement = `ScholarFi request\nAddress: ${address}\nIssued at: ${new Date().toISOString()}`;
  const signature = await signer.signMessage(statement);
  // HTTP header values cannot contain newlines, so send the signed text as base64.
  return {
    "X-Wallet-Address": address,
    "X-Wallet-Signature": signature,
    "X-Wallet-Statement": btoa(statement),
  };
};

const apiRequest = async (path, { method = "GET", body, authAddress, headers = {} } = {}) => {
  requireApi();
  const requestHeaders = { Accept: "application/json", ...headers };
  if (body) requestHeaders["Content-Type"] = "application/json";
  if (authAddress) Object.assign(requestHeaders, await walletAuthHeaders(authAddress));

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) throw new Error(`ScholarFi API ${method} ${path} failed (${response.status}).`);
  if (response.status === 204) return null;
  return response.json();
};

const writeContract = async (key, method, args = [], value = null) => {
  const address = requireContract(key);
  if (!window.ethereum) throw new Error("Connect a wallet to submit this transaction.");

  const provider = new ethers.providers.Web3Provider(window.ethereum);
  const network = await provider.getNetwork();
  if (network.chainId !== CHAIN_ID) {
    throw new Error(`Switch your wallet to chain ${CHAIN_ID} before continuing.`);
  }

  const signer = provider.getSigner();
  const contract = new ethers.Contract(address, getABI(key), signer);
  const callArgs = value ? [...args, { value: ethers.utils.parseEther(String(value)) }] : args;
  const transaction = await contract[method](...callArgs);
  const receipt = await transaction.wait();
  return receipt.transactionHash;
};

export const getSnapshot = async () => {
  const [projects, users, investments, messages, requests] = await Promise.all([
    apiRequest("/projects"),
    apiRequest("/users"),
    apiRequest("/investments"),
    apiRequest("/messages"),
    apiRequest("/requests"),
  ]);

  return {
    projects: asArray(projects),
    users: asArray(users),
    investments: asArray(investments),
    messages: asArray(messages),
    requests: asArray(requests),
  };
};

export const registerUser = async ({ address, name, email, role }) => {
  await writeContract("registry", "register", []);
  return apiRequest("/users", {
    method: "POST",
    authAddress: address,
    body: { address, name, email, role },
  });
};

export const addProject = async ({ owner, name, description, githubLink, category, goal }) => {
  const txHash = await writeContract("pitch", "pitchProject", [name, description, githubLink]);
  return apiRequest("/projects", {
    method: "POST",
    authAddress: owner,
    body: { owner, name, description, githubLink, category, goal, txHash },
  });
};

export const invest = async ({ projectId, investor, amount }) => {
  const value = Number(amount);
  if (!value || value <= 0) throw new Error("Enter a valid funding amount.");
  const txHash = await writeContract("funding", "fundProject", [projectId], value);
  return apiRequest("/investments", {
    method: "POST",
    authAddress: investor,
    body: { projectId, investor, amount: value, txHash },
  });
};

export const addMilestone = async ({ projectId, title, actor }) =>
  apiRequest(`/projects/${projectId}/milestones`, {
    method: "POST",
    authAddress: actor,
    body: { title },
  });

export const toggleMilestone = async ({ projectId, milestoneId, actor }) =>
  apiRequest(`/projects/${projectId}/milestones/${milestoneId}/toggle`, {
    method: "POST",
    authAddress: actor,
  });

export const sendMessage = async ({ from, to, text }) =>
  apiRequest("/messages", {
    method: "POST",
    authAddress: from,
    body: { to, text },
  });

export const requestFunding = async ({ from, to }) =>
  apiRequest("/requests", {
    method: "POST",
    authAddress: from,
    body: { to },
  });
