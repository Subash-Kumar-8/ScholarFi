import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import InvestorDashboard from "./investerDasboard";
import ScholarFund from "./scholarfund";
import { addProject, DEMO_ACCOUNT } from "./demoData";
import { Modal } from "./UI";
import { Web3Provider } from "./Web3Context";

beforeEach(() => {
  window.localStorage.clear();
});

test("modal stays open when its content is clicked", () => {
  const onClose = jest.fn();
  render(
    <Modal title="Project details" onClose={onClose}>
      <button type="button">Inside action</button>
    </Modal>
  );

  fireEvent.click(screen.getByRole("button", { name: "Inside action" }));
  expect(onClose).not.toHaveBeenCalled();
});

test("modal closes when the backdrop is clicked", () => {
  const onClose = jest.fn();
  const { container } = render(
    <Modal title="Project details" onClose={onClose}>
      <p>Details</p>
    </Modal>
  );

  fireEvent.click(container.querySelector(".modal-backdrop"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("investor message button opens the chat dialog", () => {
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Web3Provider>
        <InvestorDashboard />
      </Web3Provider>
    </MemoryRouter>
  );

  fireEvent.click(screen.getAllByRole("button", { name: "Message" })[0]);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByText(/Chat with/i)).toBeInTheDocument();
});

test("a project pitched by the current wallet can be funded", () => {
  addProject({
    owner: DEMO_ACCOUNT,
    name: "Self Funded Research",
    description: "Research funded by its own author.",
    githubLink: "https://github.com/example/self-funded",
    category: "Research",
    goal: 1,
  });

  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Web3Provider>
        <ScholarFund />
      </Web3Provider>
    </MemoryRouter>
  );

  const card = screen.getByText("Self Funded Research").closest(".card");
  expect(within(card).getByText("Your project")).toBeInTheDocument();
  fireEvent.click(within(card).getByRole("button", { name: "Fund this project" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByText(/Fund Self Funded Research/i)).toBeInTheDocument();
});
