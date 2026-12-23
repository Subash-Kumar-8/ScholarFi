import { SCHOLARFI_REGISTRY_ADDRESS } from "./Contract/deployment/addresses/ScholarFiRegistry";
import { SCHOLARFI_SIGNUP_ADDRESS } from "./Contract/deployment/addresses/ScholarFiSignup";
import { SCHOLARFI_PITCH_ADDRESS } from "./Contract/deployment/addresses/ScholarFiPitch";
import { SCHOLARFI_FUNDING_ADDRESS } from "./Contract/deployment/addresses/ScholarFiFunding";

const env = process.env;
const clean = (value) => String(value || "").trim();

const NETWORKS = {
  sepolia: {
    chainId: 11142220,
    chainName: "Celo Sepolia",
    nativeCurrency: { name: "CELO", symbol: "CELO", decimals: 18 },
    rpcUrls: ["https://forno.celo-sepolia.celo-testnet.org"],
    blockExplorerUrls: ["https://celo-sepolia.blockscout.com"],
  },
  mainnet: {
    chainId: 42220,
    chainName: "Celo Mainnet",
    nativeCurrency: { name: "CELO", symbol: "CELO", decimals: 18 },
    rpcUrls: ["https://forno.celo.org"],
    blockExplorerUrls: ["https://celoscan.io"],
  },
};

const rawNetwork = clean(env.REACT_APP_NETWORK).toLowerCase();
const rawChainId = clean(env.REACT_APP_CHAIN_ID);
const parsedChainId = rawChainId ? Number(rawChainId) : null;

// Resolve the network explicitly so the chain ID, RPC URL, and explorer URL
// always describe the same network. A conflicting REACT_APP_CHAIN_ID is
// reported by getConfigIssues() rather than silently overriding the selection.
const networkKey = rawNetwork || (parsedChainId === NETWORKS.mainnet.chainId ? "mainnet" : "sepolia");
const baseNetwork = NETWORKS[networkKey] || NETWORKS.sepolia;

export const CHAIN_ID = baseNetwork.chainId;

export const CHAIN_PARAMS = {
  chainId: `0x${CHAIN_ID.toString(16)}`,
  chainName: baseNetwork.chainName,
  nativeCurrency: baseNetwork.nativeCurrency,
  rpcUrls: [clean(env.REACT_APP_RPC_URL) || baseNetwork.rpcUrls[0]],
  blockExplorerUrls: [clean(env.REACT_APP_EXPLORER_URL) || baseNetwork.blockExplorerUrls[0]],
};

// Local dev defaults to the API started by `npm start` in server/. Production
// builds still require REACT_APP_API_BASE_URL explicitly.
const DEV_API_BASE_URL = "http://localhost:4000";
// Accept both REACT_APP_API_BASE_URL (existing configuration) and
// REACT_APP_API_URL as an alias for the ScholarFi backend.
const configuredApiUrl = clean(env.REACT_APP_API_BASE_URL) || clean(env.REACT_APP_API_URL);
export const API_BASE_URL = (
  configuredApiUrl || (env.NODE_ENV === "production" ? "" : DEV_API_BASE_URL)
).replace(/\/$/, "");

// Celo Sepolia deployment addresses from blockchain/addresses/. Env vars still
// take precedence so a different deployment can be used without a code change.
const CONTRACT_DEFAULTS = {
  registry: SCHOLARFI_REGISTRY_ADDRESS,
  signup: SCHOLARFI_SIGNUP_ADDRESS,
  pitch: SCHOLARFI_PITCH_ADDRESS,
  funding: SCHOLARFI_FUNDING_ADDRESS,
};

export const CONTRACT_ADDRESSES = Object.fromEntries(
  Object.entries(CONTRACT_DEFAULTS).map(([key, fallback]) => [
    key,
    clean(env[`REACT_APP_${key.toUpperCase()}_CONTRACT`]) || fallback,
  ])
);

export const DEMO_ENABLED =
  env.REACT_APP_ENABLE_DEMO === "true" ||
  (env.NODE_ENV !== "production" && env.REACT_APP_ENABLE_DEMO !== "false");

export const REQUIRED_CONTRACTS = ["registry", "pitch", "funding"];

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const isLocalUrl = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);

const wrongNetworkUrl = (url, network) => {
  const value = String(url || "").toLowerCase();
  if (!value) return false;
  return network === "sepolia"
    ? /forno\.celo\.org|celoscan\.io/.test(value)
    : /forno\.celo-sepolia|celo-sepolia\.blockscout\.com/.test(value);
};

export const getConfigIssues = () => {
  const issues = [];

  if (rawNetwork && !NETWORKS[rawNetwork]) {
    issues.push("REACT_APP_NETWORK must be sepolia or mainnet.");
  }
  if (rawChainId && (!Number.isInteger(parsedChainId) || parsedChainId <= 0)) {
    issues.push("REACT_APP_CHAIN_ID must be a positive integer.");
  }
  if (
    rawNetwork && NETWORKS[rawNetwork] && rawChainId &&
    Number.isInteger(parsedChainId) &&
    parsedChainId !== NETWORKS[rawNetwork].chainId
  ) {
    issues.push(
      `REACT_APP_CHAIN_ID must be ${NETWORKS[rawNetwork].chainId} for REACT_APP_NETWORK=${rawNetwork}.`
    );
  }
  if (wrongNetworkUrl(clean(env.REACT_APP_RPC_URL), networkKey)) {
    issues.push("REACT_APP_RPC_URL does not match the selected network.");
  }
  if (wrongNetworkUrl(clean(env.REACT_APP_EXPLORER_URL), networkKey)) {
    issues.push("REACT_APP_EXPLORER_URL does not match the selected network.");
  }

  if (DEMO_ENABLED) return issues;

  if (!API_BASE_URL) {
    issues.push("Set REACT_APP_API_BASE_URL to your ScholarFi backend URL.");
  } else if (env.NODE_ENV === "production" && !API_BASE_URL.startsWith("https://") && !isLocalUrl(API_BASE_URL)) {
    issues.push("The production API URL must use HTTPS.");
  }

  REQUIRED_CONTRACTS.forEach((key) => {
    const addressValue = CONTRACT_ADDRESSES[key];
    if (!addressValue) issues.push(`Set the deployed ${key} contract address.`);
    else if (!ADDRESS_PATTERN.test(addressValue)) issues.push(`The ${key} contract address is invalid.`);
  });

  if (networkKey === "mainnet" &&
      CONTRACT_ADDRESSES.registry === CONTRACT_DEFAULTS.registry) {
    issues.push("Mainnet requires explicit mainnet contract address overrides.");
  }
  return issues;
};
