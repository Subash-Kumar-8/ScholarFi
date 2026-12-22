import { ethers } from "ethers";
import { API_BASE_URL, CHAIN_ID, CONTRACT_ADDRESSES } from "../config";
import { getABI } from "../Contract/contract";

export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

// Reuse one ethers provider for the injected wallet. Creating a new
// Web3Provider for every request attaches new listeners each time and triggers
// MetaMask "MaxListenersExceededWarning" messages during onboarding.
let cachedProvider = null;
let cachedEthereum = null;
const getProvider = (message = "Connect a wallet to continue.") => {
  if (!window.ethereum) throw new Error(message);
  if (!cachedProvider || cachedEthereum !== window.ethereum) {
    cachedEthereum = window.ethereum;
    cachedProvider = new ethers.providers.Web3Provider(window.ethereum);
  }
  return cachedProvider;
};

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

const walletAuthHeaders = async (address, { method, path, body }) => {
  const provider = getProvider("Connect a wallet to sign this request.");
  const signer = provider.getSigner();
  const signerAddress = await signer.getAddress();
  if (signerAddress.toLowerCase() !== address.toLowerCase()) {
    throw new Error("The connected wallet does not match the active account.");
  }

  const bodyHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(canonicalBody(body)));
  const statement = [
    "ScholarFi request",
    `Address: ${address}`,
    `Method: ${method}`,
    `Path: ${path}`,
    `Body: ${bodyHash}`,
    `Issued at: ${new Date().toISOString()}`,
  ].join("\n");
  const signature = await signer.signMessage(statement);
  // HTTP header values cannot contain newlines, so send the signed text as base64.
  return {
    "X-Wallet-Address": address,
    "X-Wallet-Signature": signature,
    "X-Wallet-Statement": btoa(statement),
  };
};

const fetchWithTimeout = async (url, options) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The ScholarFi API did not respond in time. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const apiRequest = async (path, { method = "GET", body, authAddress, signPath, headers = {} } = {}) => {
  requireApi();
  const requestHeaders = { Accept: "application/json", ...headers };
  if (body) requestHeaders["Content-Type"] = "application/json";
  if (authAddress) {
    Object.assign(
      requestHeaders,
      await walletAuthHeaders(authAddress, { method, path: signPath || path, body })
    );
  }

  const response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let detail = "";
    try {
      const payload = await response.json();
      if (payload?.error?.message) detail = `: ${payload.error.message}`;
    } catch (error) {
      /* non-JSON error response */
    }
    throw new Error(`ScholarFi API ${method} ${path} failed (${response.status})${detail}`);
  }
  if (response.status === 204) return null;
  return response.json();
};

const writeContract = async (key, method, args = [], value = null) => {
  const address = requireContract(key);
  const provider = getProvider("Connect a wallet to submit this transaction.");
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

const sameAddress = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();

export const getSnapshot = async (address = "") => {
  const query = encodeURIComponent(address);
  const signedRead = (path) =>
    address
      ? apiRequest(`${path}?address=${query}`, { authAddress: address, signPath: path }).catch(() => [])
      : Promise.resolve([]);
  const ownProfile = address ? apiRequest("/users/me", { authAddress: address }).catch(() => null) : Promise.resolve(null);

  const [projects, users, investments, messages, requests, own] = await Promise.all([
    apiRequest("/projects"),
    apiRequest("/users"),
    apiRequest("/investments"),
    signedRead("/messages"),
    signedRead("/requests"),
    ownProfile,
  ]);

  const publicUsers = asArray(users).map((user) =>
    own && sameAddress(user.address, own.address) ? { ...user, ...own } : user
  );

  return {
    projects: asArray(projects),
    users: publicUsers,
    investments: asArray(investments),
    messages: asArray(messages),
    requests: asArray(requests),
  };
};

export const registerUser = async ({ address, name, email, role }) => {
  const txHash = await writeContract("registry", "register", []);
  return apiRequest("/users", {
    method: "POST",
    authAddress: address,
    body: { address, name, email, role, txHash },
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
