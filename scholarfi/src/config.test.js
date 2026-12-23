const originalNodeEnv = process.env.NODE_ENV;
const originalApiUrl = process.env.REACT_APP_API_BASE_URL;
const originalDemo = process.env.REACT_APP_ENABLE_DEMO;
const networkEnvKeys = [
  "REACT_APP_NETWORK",
  "REACT_APP_CHAIN_ID",
  "REACT_APP_RPC_URL",
  "REACT_APP_EXPLORER_URL",
];
const originalNetworkEnv = Object.fromEntries(
  networkEnvKeys.map((key) => [key, process.env[key]])
);

const restoreEnv = () => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  if (originalApiUrl === undefined) delete process.env.REACT_APP_API_BASE_URL;
  else process.env.REACT_APP_API_BASE_URL = originalApiUrl;

  if (originalDemo === undefined) delete process.env.REACT_APP_ENABLE_DEMO;
  else process.env.REACT_APP_ENABLE_DEMO = originalDemo;

  networkEnvKeys.forEach((key) => {
    if (originalNetworkEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalNetworkEnv[key];
  });
};

afterEach(() => {
  restoreEnv();
  jest.resetModules();
});

test("defaults to the local API in development", () => {
  jest.resetModules();
  delete process.env.REACT_APP_API_BASE_URL;
  delete process.env.REACT_APP_ENABLE_DEMO;
  process.env.NODE_ENV = "development";

  const { API_BASE_URL } = require("./config");
  expect(API_BASE_URL).toBe("http://localhost:4000");
});

test("uses an explicit API URL when provided", () => {
  jest.resetModules();
  process.env.NODE_ENV = "development";
  process.env.REACT_APP_API_BASE_URL = "https://api.example.com/";

  const { API_BASE_URL } = require("./config");
  expect(API_BASE_URL).toBe("https://api.example.com");
});

test("requires an explicit API URL in production", () => {
  jest.resetModules();
  delete process.env.REACT_APP_API_BASE_URL;
  process.env.NODE_ENV = "production";
  process.env.REACT_APP_ENABLE_DEMO = "false";

  const { API_BASE_URL, getConfigIssues } = require("./config");
  expect(API_BASE_URL).toBe("");
  expect(getConfigIssues()).toContain("Set REACT_APP_API_BASE_URL to your ScholarFi backend URL.");
});

test("maps sepolia and mainnet chain IDs with matching RPC and explorer URLs", () => {
  jest.resetModules();
  process.env.NODE_ENV = "development";
  process.env.REACT_APP_ENABLE_DEMO = "false";
  process.env.REACT_APP_API_BASE_URL = "https://api.example.com";
  delete process.env.REACT_APP_NETWORK;
  delete process.env.REACT_APP_CHAIN_ID;
  delete process.env.REACT_APP_RPC_URL;
  delete process.env.REACT_APP_EXPLORER_URL;
  process.env.REACT_APP_CHAIN_ID = "42220";

  let config = require("./config");
  expect(config.CHAIN_ID).toBe(42220);
  expect(config.CHAIN_PARAMS.chainName).toBe("Celo Mainnet");
  expect(config.CHAIN_PARAMS.rpcUrls).toEqual(["https://forno.celo.org"]);
  expect(config.CHAIN_PARAMS.blockExplorerUrls).toEqual(["https://celoscan.io"]);
  expect(config.getConfigIssues()).toContain("Mainnet requires explicit mainnet contract address overrides.");

  jest.resetModules();
  process.env.REACT_APP_CHAIN_ID = "11142220";
  config = require("./config");
  expect(config.CHAIN_ID).toBe(11142220);
  expect(config.CHAIN_PARAMS.chainName).toBe("Celo Sepolia");
  expect(config.CHAIN_PARAMS.rpcUrls).toEqual(["https://forno.celo-sepolia.celo-testnet.org"]);
  expect(config.CHAIN_PARAMS.blockExplorerUrls).toEqual(["https://celo-sepolia.blockscout.com"]);
  expect(config.getConfigIssues()).toEqual([]);
});

test("rejects conflicting network/chain ID and mismatched RPC or explorer URLs", () => {
  jest.resetModules();
  process.env.NODE_ENV = "development";
  process.env.REACT_APP_ENABLE_DEMO = "false";
  process.env.REACT_APP_API_BASE_URL = "https://api.example.com";
  process.env.REACT_APP_NETWORK = "sepolia";
  process.env.REACT_APP_CHAIN_ID = "42220";
  process.env.REACT_APP_RPC_URL = "https://forno.celo.org";
  process.env.REACT_APP_EXPLORER_URL = "https://celoscan.io";

  let config = require("./config");
  expect(config.CHAIN_ID).toBe(11142220);
  expect(config.CHAIN_PARAMS.rpcUrls).toEqual(["https://forno.celo.org"]);
  expect(config.getConfigIssues()).toEqual(
    expect.arrayContaining([
      "REACT_APP_CHAIN_ID must be 11142220 for REACT_APP_NETWORK=sepolia.",
      "REACT_APP_RPC_URL does not match the selected network.",
      "REACT_APP_EXPLORER_URL does not match the selected network.",
    ])
  );

  jest.resetModules();
  process.env.REACT_APP_NETWORK = "alfajores";
  delete process.env.REACT_APP_CHAIN_ID;
  config = require("./config");
  expect(config.getConfigIssues()).toContain("REACT_APP_NETWORK must be sepolia or mainnet.");
});
