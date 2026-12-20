import { CHAIN_ID, CONTRACT_ADDRESSES as configuredAddresses } from "../config";
import { SCHOLARFI_REGISTRY_ABI } from "./deployment/abis/ScholarFiRegistry";
import { SCHOLARFI_SIGNUP_ABI } from "./deployment/abis/ScholarFiSignup";
import { SCHOLARFI_PITCH_ABI } from "./deployment/abis/ScholarFiPitch";
import { SCHOLARFI_FUNDING_ABI } from "./deployment/abis/ScholarFiFunding";

const abiFromEnv = (key, fallback) => {
  try {
    const raw = process.env[key];
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.warn(`Could not parse ${key}; using the bundled ABI.`, error);
    return fallback;
  }
};

// Compiled ABIs from blockchain/abis/. Env vars still take precedence.
export const CONTRACT_ABIS = {
  registry: SCHOLARFI_REGISTRY_ABI,
  signup: SCHOLARFI_SIGNUP_ABI,
  pitch: SCHOLARFI_PITCH_ABI,
  funding: SCHOLARFI_FUNDING_ABI,
};

export const CELO_CHAIN_ID = CHAIN_ID;
export const CELO_ALFAJORES_CHAIN_ID = CHAIN_ID;
export const CONTRACT_ADDRESSES = configuredAddresses;

export const getABI = (key) => abiFromEnv(`REACT_APP_${key.toUpperCase()}_ABI`, CONTRACT_ABIS[key]);

export const CONTRACT_ADDRESS = CONTRACT_ADDRESSES.registry;
export const CONTRACT_ABI = getABI("registry");
