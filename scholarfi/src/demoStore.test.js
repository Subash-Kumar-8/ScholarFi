import {
  DEMO_ACCOUNT,
  getInvestments,
  getProject,
  getUser,
  invest,
  registerUser,
  requestFunding,
  getRequestsFrom,
  resetState,
  toggleMilestone,
} from "./demoData";
import { projectProgress, sameAddress } from "./utils";

beforeEach(() => {
  window.localStorage.clear();
  resetState();
});

test("address comparisons ignore case", () => {
  expect(sameAddress(DEMO_ACCOUNT, DEMO_ACCOUNT.toUpperCase())).toBe(true);
  expect(sameAddress(DEMO_ACCOUNT, "0x1234")).toBe(false);
});

test("the demo wallet starts without a profile and registration creates one", () => {
  expect(getUser(DEMO_ACCOUNT)).toBeNull();

  const user = registerUser({
    address: DEMO_ACCOUNT,
    name: "New Investor",
    email: "new@example.com",
    role: "investor",
  });

  expect(user).toMatchObject({ name: "New Investor", role: "investor" });
  expect(getUser(DEMO_ACCOUNT)).toEqual(user);
});

test("investing updates funding and records the pledge", () => {
  const before = getProject(1).funded;
  invest({ projectId: 1, investor: DEMO_ACCOUNT, amount: 0.5 });

  expect(getProject(1).funded).toBeCloseTo(before + 0.5, 3);
  expect(getInvestments(DEMO_ACCOUNT)).toHaveLength(1);
});

test("milestone status changes project progress", () => {
  const project = getProject(3);
  const before = projectProgress(project);
  const pending = project.milestones.find((milestone) => !milestone.done);

  toggleMilestone({ projectId: project.id, milestoneId: pending.id });
  expect(projectProgress(getProject(3))).toBeGreaterThan(before);
});

test("funding requests are stored for the sender", () => {
  requestFunding({ from: DEMO_ACCOUNT, to: "0x2222222222222222222222222222222222222222" });
  expect(getRequestsFrom(DEMO_ACCOUNT.toUpperCase())).toHaveLength(1);
});
