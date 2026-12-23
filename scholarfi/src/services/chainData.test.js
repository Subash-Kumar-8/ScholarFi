import { apiRequest, RETRY_CONFIG, setApiStatusHandler } from "./chainData";

const FIXED_DELAY_MS = 7_500; // Math.random() = 0.5 -> 5000 + 0.5 * 5000

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await Promise.resolve();
};

const jsonResponse = (status, payload = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => payload,
});

// Runs a promise while advancing fake timers so retry delays resolve naturally.
const runWithTimers = async (promise) => {
  let settled = false;
  let value;
  let failure;
  promise.then(
    (result) => { settled = true; value = result; },
    (error) => { settled = true; failure = error; }
  );

  for (let i = 0; i < 20 && !settled; i += 1) {
    await flush();
    if (settled) break;
    jest.advanceTimersByTime(FIXED_DELAY_MS);
    await flush();
  }
  if (!settled) throw new Error("Request did not settle within the allowed timer steps.");
  if (failure) throw failure;
  return value;
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Math, "random").mockReturnValue(0.5);
  global.fetch = jest.fn();
  setApiStatusHandler(null);
});

afterEach(() => {
  setApiStatusHandler(null);
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete global.fetch;
});

test("successful request completes without retries", async () => {
  const statuses = [];
  setApiStatusHandler((status) => statuses.push(status));
  global.fetch.mockResolvedValue(jsonResponse(200, { projects: [1] }));

  const result = await runWithTimers(apiRequest("/projects"));

  expect(result).toEqual({ projects: [1] });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(statuses.map((status) => status.state)).toEqual(["waking", "ok"]);
});

test.each([502, 503, 504])("retries HTTP %i with a 5-10s randomized delay and stops on success", async (status) => {
  const statuses = [];
  setApiStatusHandler((statusUpdate) => statuses.push(statusUpdate));
  const timestamps = [];
  global.fetch.mockImplementation(async () => {
    timestamps.push(Date.now());
    return timestamps.length === 1 ? jsonResponse(status) : jsonResponse(200, { ok: true });
  });

  const result = await runWithTimers(apiRequest("/projects"));

  expect(result).toEqual({ ok: true });
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(timestamps[1] - timestamps[0]).toBeGreaterThanOrEqual(RETRY_CONFIG.minDelayMs);
  expect(timestamps[1] - timestamps[0]).toBeLessThanOrEqual(RETRY_CONFIG.maxDelayMs);
  expect(timestamps[1]).toBeGreaterThan(timestamps[0]);
  expect(statuses.filter((item) => item.state === "retrying")).toHaveLength(1);
  expect(statuses[statuses.length - 1].state).toBe("ok");
});

test("retries mixed 502/503/504 failures with a delay before every retry", async () => {
  const timestamps = [];
  global.fetch.mockImplementation(async () => {
    timestamps.push(Date.now());
    if (timestamps.length === 1) return jsonResponse(503);
    if (timestamps.length === 2) return jsonResponse(502);
    if (timestamps.length === 3) return jsonResponse(504);
    return jsonResponse(200, { done: true });
  });

  const result = await runWithTimers(apiRequest("/projects"));

  expect(result).toEqual({ done: true });
  expect(global.fetch).toHaveBeenCalledTimes(4);
  for (let i = 1; i < timestamps.length; i += 1) {
    const gap = timestamps[i] - timestamps[i - 1];
    expect(gap).toBeGreaterThanOrEqual(RETRY_CONFIG.minDelayMs);
    expect(gap).toBeLessThanOrEqual(RETRY_CONFIG.maxDelayMs);
  }
});

test("performs at most 3 retries then returns the final error", async () => {
  const statuses = [];
  setApiStatusHandler((status) => statuses.push(status));
  global.fetch.mockResolvedValue(jsonResponse(503, { error: { message: "Service unavailable" } }));

  let failure;
  try {
    await runWithTimers(apiRequest("/projects"));
  } catch (error) {
    failure = error;
  }

  expect(global.fetch).toHaveBeenCalledTimes(RETRY_CONFIG.maxRetries + 1);
  expect(failure.message).toContain("(503)");
  expect(failure.message).toContain("Service unavailable");
  expect(statuses.filter((status) => status.state === "retrying")).toHaveLength(RETRY_CONFIG.maxRetries);
  expect(statuses[statuses.length - 1].state).toBe("error");
});

test.each([400, 401, 403, 404, 422])("does not retry permanent HTTP %i errors", async (status) => {
  global.fetch.mockResolvedValue(jsonResponse(status, { error: { message: "Bad request" } }));

  let failure;
  try {
    await runWithTimers(apiRequest("/projects"));
  } catch (error) {
    failure = error;
  }

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(failure.message).toContain(`(${status})`);
});

test("retries network errors and request timeouts", async () => {
  const timestamps = [];
  global.fetch.mockImplementation(() => {
    timestamps.push(Date.now());
    if (timestamps.length === 1) return Promise.reject(new TypeError("Failed to fetch"));
    if (timestamps.length === 2) {
      // A request that never completes until the 15s timeout aborts it.
      return new Promise((resolve, reject) => {
        global.fetch.mock.calls[1][1].signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    }
    return Promise.resolve(jsonResponse(200, { recovered: true }));
  });

  const result = await runWithTimers(apiRequest("/projects"));

  expect(result).toEqual({ recovered: true });
  expect(global.fetch).toHaveBeenCalledTimes(3);
  expect(timestamps[1] - timestamps[0]).toBeGreaterThanOrEqual(RETRY_CONFIG.minDelayMs);
  expect(timestamps[2] - timestamps[1]).toBeGreaterThanOrEqual(15_000);
});

test("preserves request headers, method, payload and response handling across retries", async () => {
  global.fetch
    .mockResolvedValueOnce(jsonResponse(502))
    .mockResolvedValueOnce(jsonResponse(200, { id: 7 }));

  const result = await runWithTimers(
    apiRequest("/projects", {
      method: "POST",
      headers: { "X-Wallet-Address": "0xabc" },
      body: { owner: "0xabc", name: "Research", txHash: "0xdeadbeef" },
    })
  );

  expect(result).toEqual({ id: 7 });
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[0][1]).toEqual(global.fetch.mock.calls[1][1]);
  expect(global.fetch.mock.calls[0][1].method).toBe("POST");
  expect(global.fetch.mock.calls[0][1].body).toBe(
    JSON.stringify({ owner: "0xabc", name: "Research", txHash: "0xdeadbeef" })
  );
  expect(global.fetch.mock.calls[0][1].headers["X-Wallet-Address"]).toBe("0xabc");
});

test.each(["/users", "/projects", "/investments"])("retries idempotent write %s without duplicating the transaction", async (path) => {
  global.fetch
    .mockResolvedValueOnce(jsonResponse(502))
    .mockResolvedValueOnce(jsonResponse(200, { txHash: "0xabc" }));

  const result = await runWithTimers(
    apiRequest(path, { method: "POST", body: { txHash: "0xabc" } })
  );

  expect(result).toEqual({ txHash: "0xabc" });
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[0][1].body).toBe(global.fetch.mock.calls[1][1].body);
});

test.each([
  "/messages",
  "/requests",
  "/projects/1/milestones",
  "/projects/1/milestones/2/toggle",
])("never retries non-idempotent write %s", async (path) => {
  global.fetch.mockResolvedValue(jsonResponse(502));

  let failure;
  try {
    await runWithTimers(apiRequest(path, { method: "POST", body: { text: "hello" } }));
  } catch (error) {
    failure = error;
  }

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(failure.message).toContain("(502)");
});

test("cancels pending retry delay when the caller aborts", async () => {
  const controller = new AbortController();
  let statusCount = 0;
  setApiStatusHandler((status) => {
    if (status.state === "retrying") {
      statusCount += 1;
      controller.abort();
    }
  });
  global.fetch.mockResolvedValue(jsonResponse(503));

  let failure;
  try {
    await runWithTimers(apiRequest("/projects", { signal: controller.signal }));
  } catch (error) {
    failure = error;
  }

  expect(statusCount).toBe(1);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(failure.code).toBe("REQUEST_CANCELLED");
});
