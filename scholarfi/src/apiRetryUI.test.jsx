import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppShell from "./AppShell";
import { Web3Provider, useWeb3 } from "./Web3Context";

jest.mock("./config", () => ({
  ...jest.requireActual("./config"),
  DEMO_ENABLED: false,
  API_BASE_URL: "http://localhost:4000",
  getConfigIssues: () => [],
}));

const flush = async () => {
  for (let i = 0; i < 80; i += 1) await Promise.resolve();
};

function BusyProbe() {
  const { busy } = useWeb3();
  return <span data-testid="busy-state">{String(busy)}</span>;
}

beforeEach(() => {
  window.localStorage.clear();
  jest.useFakeTimers();
  jest.spyOn(Math, "random").mockReturnValue(0.5);
  global.__pendingInitial = true;
  global.fetch = jest.fn().mockImplementation((url, init) => {
    if (global.__pendingInitial) {
      return new Promise((resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    }
    return Promise.resolve({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "Service unavailable" } }),
    });
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete global.fetch;
  delete global.__pendingInitial;
});

test("shows waking and retrying messages with the shared loading indicator and supports cancellation", async () => {
  await act(async () => {
    render(
      <MemoryRouter>
        <Web3Provider>
          <AppShell />
          <BusyProbe />
        </Web3Provider>
      </MemoryRouter>
    );
    await flush();
  });

  expect(screen.getByTestId("busy-state")).toHaveTextContent("true");
  expect(screen.getAllByText("Waking up ScholarFi server. Please wait...").length).toBeGreaterThan(0);
  expect(document.querySelector(".spinner-border")).toBeInTheDocument();

  global.__pendingInitial = false;
  await act(async () => {
    jest.advanceTimersByTime(15_000); // initial request times out and schedules a retry
    await flush();
  });
  expect(screen.getByTestId("busy-state")).toHaveTextContent("true");
  expect(screen.getAllByText("Server is taking longer than expected. Retrying...").length).toBeGreaterThan(0);
  expect(document.querySelector(".spinner-border")).toBeInTheDocument();

  await act(async () => {
    jest.advanceTimersByTime(7_500); // retry delay completes and requests are sent again
    await flush();
  });
  const callsAfterRetry = global.fetch.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => {
    jest.advanceTimersByTime(30_000);
    await flush();
  });

  expect(global.fetch.mock.calls.length).toBe(callsAfterRetry);
  expect(screen.getByTestId("busy-state")).toHaveTextContent("false");
});
