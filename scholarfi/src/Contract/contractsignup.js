import { CONTRACT_ABIS, CONTRACT_ADDRESSES, getABI } from "./contract";

export { CONTRACT_ADDRESSES as SIGNUP_ADDRESSES, CONTRACT_ABIS as SIGNUP_ABIS } from "./contract";

export const SIGNUP_CONTRACT_ADDRESS = CONTRACT_ADDRESSES.signup;
export const SIGNUP_CONTRACT_ABI = getABI("signup");
