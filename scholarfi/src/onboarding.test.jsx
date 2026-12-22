import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import JoinPage from "./JoinPage";
import SignupPage from "./SignupPage";
import { DEMO_ACCOUNT, getUser } from "./demoData";
import { Web3Provider } from "./Web3Context";

const renderOnboarding = (path) =>
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Web3Provider>
        <Routes>
          <Route path="/scholarJoin" element={<JoinPage role="scholar" />} />
          <Route path="/investorJoin" element={<JoinPage role="investor" />} />
          <Route path="/scholarSignup" element={<SignupPage role="scholar" />} />
          <Route path="/investorSignup" element={<SignupPage role="investor" />} />
          <Route path="/scholarDashboard" element={<div>Scholar profile ready</div>} />
          <Route path="/investordashboard" element={<div>Investor profile ready</div>} />
        </Routes>
      </Web3Provider>
    </MemoryRouter>
  );

beforeEach(() => {
  window.localStorage.clear();
  delete window.ethereum;
});

test("joining as a scholar continues to the profile form", async () => {
  renderOnboarding("/scholarJoin");

  fireEvent.click(screen.getByRole("button", { name: /connect metamask/i }));

  expect(await screen.findByRole("heading", { name: /create your scholar profile/i })).toBeInTheDocument();
  expect(getUser(DEMO_ACCOUNT)).toBeNull();
});

test("submitting the investor form creates an investor profile", async () => {
  renderOnboarding("/investorSignup");

  fireEvent.change(await screen.findByLabelText(/full name/i), { target: { value: "Ada Investor" } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "ada@example.com" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: /create profile/i }));

  expect(await screen.findByText("Investor profile ready")).toBeInTheDocument();
  expect(getUser(DEMO_ACCOUNT)).toMatchObject({
    name: "Ada Investor",
    email: "ada@example.com",
    role: "investor",
  });
});
