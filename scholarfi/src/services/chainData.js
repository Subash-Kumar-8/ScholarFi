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
const MAX_RETRIES = 3;
const MIN_RETRY_DELAY_MS = 5_000;
const MAX_RETRY_DELAY_MS = 10_000;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);
export const RETRY_CONFIG = {
  maxRetries: MAX_RETRIES,
  minDelayMs: MIN_RETRY_DELAY_MS,
  maxDelayMs: MAX_RETRY_DELAY_MS,
  retryableStatuses: Array.from(RETRYABLE_STATUS_CODES),
};

// Central API status listener used by the UI to show cold-start/retry messages.
let apiStatusHandler = null;
export const setApiStatusHandler = (handler) => {
  apiStatusHandler = typeof handler === "function" ? handler : null;
};
const emitApiStatus = (status) => {
  if (apiStatusHandler) apiStatusHandler(status);
};

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(createAbortError());
    };
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const createAbortError = () => {
  const error = new Error("The request was cancelled.");
  error.name = "AbortError";
  error.code = "REQUEST_CANCELLED";
  return error;
};

const randomRetryDelay = () =>
  MIN_RETRY_DELAY_MS + Math.floor(Math.random() * (MAX_RETRY_DELAY_MS - MIN_RETRY_DELAY_MS + 1));

const isRetryableStatus = (status) => RETRYABLE_STATUS_CODES.has(status);

const isRetryableNetworkError = (error) =>
  error?.name === "AbortError"
    ? false
    : error instanceof TypeError ||
      /network|failed to fetch|load failed|networkerror|econn|timeout/i.test(String(error?.message || ""));

const isIdempotentWritePath = (method, path) => {
  if (method !== "POST") return false;
  const cleanPath = String(path || "").split("?")[0];
  return cleanPath === "/users" || cleanPath === "/projects" || cleanPath === "/investments";
};

const isRetryableRequest = ({ method, path }) => {
  const upper = String(method || "GET").toUpperCase();
  if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") return true;
  // Only retry write requests when their idempotency/duplicate safety is established.
  return isIdempotentWritePath(upper, path);
};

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

const fetchWithTimeout = async (url, options, externalSignal) => {
  const controller = new AbortController();
  const timedOut = { value: false };
  const timer = setTimeout(() => {
    timedOut.value = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw createAbortError();
    }
    externalSignal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      if (externalSignal?.aborted) throw createAbortError();
      if (timedOut.value) {
        const timeoutError = new Error("The ScholarFi API did not respond in time.");
        timeoutError.name = "TimeoutError";
        timeoutError.code = "REQUEST_TIMEOUT";
        timeoutError.retryable = true;
        throw timeoutError;
      }
      throw createAbortError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
};

const buildHttpError = async (response, method, path) => {
  let detail = "";
  try {
    const payload = await response.json();
    if (payload?.error?.message) detail = `: ${payload.error.message}`;
  } catch (error) {
    /* non-JSON error response */
  }
  const err = new Error(`ScholarFi API ${method} ${path} failed (${response.status})${detail}`);
  err.status = response.status;
  err.retryable = isRetryableStatus(response.status);
  return err;
};

export const apiRequest = async (path, { method = "GET", body, authAddress, signPath, headers = {}, signal } = {}) => {
  requireApi();
  const upperMethod = String(method || "GET").toUpperCase();
  const signedPath = signPath || path;
  // Preserve the signed request statement across retries so the same authenticated
  // request can be retried safely without mutating its auth payload.
  const authHeaders = authAddress
    ? await walletAuthHeaders(authAddress, { method: upperMethod, path: signedPath, body })
    : null;

  const requestHeaders = { Accept: "application/json", ...headers };
  if (body !== undefined) requestHeaders["Content-Type"] = "application/json";
  if (authHeaders) Object.assign(requestHeaders, authHeaders);

  const url = `${API_BASE_URL}${path}`;
  const requestInit = {
    method: upperMethod,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
  const canRetry = isRetryableRequest({ method: upperMethod, path: signedPath });

  let attempt = 0; // 0 = initial request, 1..MAX_RETRIES = retry attempts
  emitApiStatus({ state: "waking" });
  while (true) {
    if (signal?.aborted) throw createAbortError();
    try {
      const response = await fetchWithTimeout(url, requestInit, signal);

      if (response.ok) {
        emitApiStatus({ state: "ok" });
        if (response.status === 204) return null;
        return response.json();
      }

      const httpError = await buildHttpError(response, upperMethod, path);
      // Do not retry ordinary 4xx errors (or any non-temporary status).
      if (!httpError.retryable || !canRetry || attempt >= MAX_RETRIES) {
        emitApiStatus({ state: "error", error: httpError });
        throw httpError;
      }

      attempt += 1;
      const delayMs = randomRetryDelay();
      emitApiStatus({ state: "retrying", attempt, maxRetries: MAX_RETRIES, delayMs, status: response.status });
      await sleep(delayMs, signal);
      // loop retries
    } catch (error) {
      if (signal?.aborted || error?.code === "REQUEST_CANCELLED") {
        emitApiStatus({ state: "cancelled" });
        throw createAbortError();
      }

      const retryable = error?.retryable === true || isRetryableNetworkError(error);
      if (!retryable || !canRetry || attempt >= MAX_RETRIES) {
        // Normalize timeout/network final errors for a clear message.
        if (error?.name === "TimeoutError") {
          error.message = "The ScholarFi API did not respond in time. Please try again.";
        } else if (isRetryableNetworkError(error)) {
          error.message = error?.message && !/failed to fetch|networkerror|load failed/i.test(error.message)
            ? error.message
            : "Could not reach the ScholarFi server. Please check your connection and try again.";
        }
        emitApiStatus({ state: "error", error });
        throw error;
      }

      attempt += 1;
      const delayMs = randomRetryDelay();
      emitApiStatus({ state: "retrying", attempt, maxRetries: MAX_RETRIES, delayMs });
      await sleep(delayMs, signal);
      // loop retries
    }
  }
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

export const getSnapshot = async (address = "", { signal } = {}) => {
  const query = encodeURIComponent(address);
  const signedRead = (path) =>
    address
      ? apiRequest(`${path}?address=${query}`, { authAddress: address, signPath: path, signal }).catch(() => [])
      : Promise.resolve([]);
  const ownProfile = address ? apiRequest("/users/me", { authAddress: address, signal }).catch(() => null) : Promise.resolve(null);

  const [projects, users, investments, messages, requests, own] = await Promise.all([
    apiRequest("/projects", { signal }),
    apiRequest("/users", { signal }),
    apiRequest("/investments", { signal }),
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

export const registerUser = async ({ address, name, email, role, signal }) => {
  const txHash = await writeContract("registry", "register", []);
  return apiRequest("/users", {
    method: "POST",
    authAddress: address,
    body: { address, name, email, role, txHash },
    signal,
  });
};

export const addProject = async ({ owner, name, description, githubLink, category, goal, signal }) => {
  const txHash = await writeContract("pitch", "pitchProject", [name, description, githubLink]);
  return apiRequest("/projects", {
    method: "POST",
    authAddress: owner,
    body: { owner, name, description, githubLink, category, goal, txHash },
    signal,
  });
};

export const invest = async ({ projectId, investor, amount, signal }) => {
  const value = Number(amount);
  if (!value || value <= 0) throw new Error("Enter a valid funding amount.");
  const txHash = await writeContract("funding", "fundProject", [projectId], value);
  return apiRequest("/investments", {
    method: "POST",
    authAddress: investor,
    body: { projectId, investor, amount: value, txHash },
    signal,
  });
};

export const addMilestone = async ({ projectId, title, actor, signal }) =>
  apiRequest(`/projects/${projectId}/milestones`, {
    method: "POST",
    authAddress: actor,
    body: { title },
    signal,
  });

export const toggleMilestone = async ({ projectId, milestoneId, actor, signal }) =>
  apiRequest(`/projects/${projectId}/milestones/${milestoneId}/toggle`, {
    method: "POST",
    authAddress: actor,
    signal,
  });

export const sendMessage = async ({ from, to, text, signal }) =>
  apiRequest("/messages", {
    method: "POST",
    authAddress: from,
    body: { to, text },
    signal,
  });

export const requestFunding = async ({ from, to, signal }) =>
  apiRequest("/requests", {
    method: "POST",
    authAddress: from,
    body: { to },
    signal,
  });
