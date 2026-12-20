const originalNodeEnv = process.env.NODE_ENV;
const originalApiUrl = process.env.REACT_APP_API_BASE_URL;
const originalDemo = process.env.REACT_APP_ENABLE_DEMO;

const restoreEnv = () => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  if (originalApiUrl === undefined) delete process.env.REACT_APP_API_BASE_URL;
  else process.env.REACT_APP_API_BASE_URL = originalApiUrl;

  if (originalDemo === undefined) delete process.env.REACT_APP_ENABLE_DEMO;
  else process.env.REACT_APP_ENABLE_DEMO = originalDemo;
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
