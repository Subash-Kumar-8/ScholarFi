import { CONTRACT_ADDRESSES, getABI } from "./contract";

export { CONTRACT_ADDRESSES as PITCH_ADDRESSES, CONTRACT_ABIS as PITCH_ABIS } from "./contract";

export const contractAddress = CONTRACT_ADDRESSES.pitch;
export const contractABI = getABI("pitch");
