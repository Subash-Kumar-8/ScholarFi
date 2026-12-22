const STORAGE_KEY = "scholarfi.data.v1";

export const DEMO_ACCOUNT = "0x000000000000000000000000000000000000dEAD";
export const SCHOLAR_DEMO = "0x1111111111111111111111111111111111111111";
export const INVESTOR_DEMO = "0x2222222222222222222222222222222222222222";

const seed = () => ({
  // DEMO_ACCOUNT is intentionally not seeded as a user. Joining in demo mode
  // must go through profile creation instead of inheriting a sample identity.
  users: [
    { address: SCHOLAR_DEMO, name: "Jayabalakumaran", email: "jayabalakumaran@scholarfi.demo", role: "scholar" },
    { address: "0x3333333333333333333333333333333333333333", name: "Scholar ABC", email: "scholarabc@scholarfi.demo", role: "scholar" },
    { address: INVESTOR_DEMO, name: "Subash Kumar", email: "subash@scholarfi.demo", role: "investor" },
    { address: "0x4444444444444444444444444444444444444444", name: "Mohammed Mafaz", email: "mafaz@scholarfi.demo", role: "investor" },
    { address: "0x5555555555555555555555555555555555555555", name: "Chelian", email: "cheolian@scholarfi.demo", role: "investor" },
  ],
  projects: [
    {
      id: 1,
      name: "ScholarFi Research Platform",
      description: "A transparent funding protocol for scholarly research with on-chain milestones.",
      githubLink: "https://github.com/Subash-Kumar-8/SchorarFi",
      owner: SCHOLAR_DEMO,
      category: "Blockchain",
      goal: 10,
      funded: 4.2,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 30,
      milestones: [
        { id: 1, title: "Literature review", done: true },
        { id: 2, title: "Prototype", done: true },
        { id: 3, title: "Testnet deployment", done: false },
      ],
    },
    {
      id: 2,
      name: "Comicdesk",
      description: "A collaborative comic drawing workspace for independent artists.",
      githubLink: "https://github.com/example/comicdesk",
      owner: SCHOLAR_DEMO,
      category: "Creative Tech",
      goal: 3,
      funded: 1.5,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 20,
      milestones: [
        { id: 1, title: "User research", done: true },
        { id: 2, title: "MVP", done: false },
      ],
    },
    {
      id: 3,
      name: "Sleep2Earn",
      description: "A sleep-tracking dApp that rewards healthy routines with testnet CELO.",
      githubLink: "https://github.com/example/sleep2earn",
      owner: "0x3333333333333333333333333333333333333333",
      category: "Health",
      goal: 5,
      funded: 2.1,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
      milestones: [
        { id: 1, title: "Data model", done: true },
        { id: 2, title: "Mobile prototype", done: false },
        { id: 3, title: "Pilot study", done: false },
      ],
    },
    {
      id: 4,
      name: "Songy",
      description: "A platform where singers publish tracks and collaborate with scholars.",
      githubLink: "https://github.com/example/songy",
      owner: "0x3333333333333333333333333333333333333333",
      category: "Creative Tech",
      goal: 2,
      funded: 0.8,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 7,
      milestones: [{ id: 1, title: "Recording flow", done: false }],
    },
  ],
  investments: [],
  messages: [],
  requests: [],
});

const read = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (error) {
    console.warn("ScholarFi demo store could not be read:", error);
  }
  const initial = seed();
  write(initial);
  return initial;
};

const write = (state) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("ScholarFi demo store could not be saved:", error);
  }
};

const update = (mutator) => {
  const state = read();
  const result = mutator(state);
  write(state);
  return result;
};

export const getState = read;
export const resetState = () => write(seed());

export const shortAddress = (address) =>
  address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";

export const sameAddress = (first, second) =>
  Boolean(first && second) && first.toLowerCase() === second.toLowerCase();

export const getUser = (address) =>
  address ? read().users.find((u) => sameAddress(u.address, address)) || null : null;

export const getUsersByRole = (role) => read().users.filter((u) => u.role === role);

export const isRegistered = (address) => Boolean(getUser(address));

export const registerUser = ({ address, name, email, role }) =>
  update((state) => {
    const existing = state.users.find((u) => sameAddress(u.address, address));
    if (existing) {
      Object.assign(existing, { name, email, role });
      return existing;
    }
    const user = { address, name, email, role };
    state.users.push(user);
    return user;
  });

export const getProjects = (owner) => {
  const projects = read().projects;
  return owner ? projects.filter((p) => sameAddress(p.owner, owner)) : projects;
};

export const getProject = (id) => read().projects.find((p) => p.id === Number(id)) || null;

export const addProject = ({ owner, name, description, githubLink, category, goal }) =>
  update((state) => {
    const id = state.projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const project = {
      id,
      name,
      description,
      githubLink,
      owner,
      category: category || "Research",
      goal: Number(goal) || 1,
      funded: 0,
      createdAt: Date.now(),
      milestones: [
        { id: 1, title: "Research phase", done: false },
        { id: 2, title: "Build & validate", done: false },
        { id: 3, title: "Final report", done: false },
      ],
    };
    state.projects.unshift(project);
    return project;
  });

export const invest = ({ projectId, investor, amount }) =>
  update((state) => {
    const project = state.projects.find((p) => p.id === Number(projectId));
    if (!project) throw new Error("Project not found");
    const value = Number(amount);
    if (!value || value <= 0) throw new Error("Enter a valid amount");
    project.funded = Number((project.funded + value).toFixed(3));
    const investment = {
      id: Date.now(),
      projectId: project.id,
      investor,
      amount: value,
      date: Date.now(),
    };
    state.investments.unshift(investment);
    return investment;
  });

export const getInvestments = (investor) => {
  const investments = read().investments;
  return investor ? investments.filter((i) => sameAddress(i.investor, investor)) : investments;
};

export const addMilestone = ({ projectId, title }) =>
  update((state) => {
    const project = state.projects.find((p) => p.id === Number(projectId));
    if (!project) throw new Error("Project not found");
    const id = project.milestones.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    project.milestones.push({ id, title, done: false });
    return project;
  });

export const toggleMilestone = ({ projectId, milestoneId }) =>
  update((state) => {
    const project = state.projects.find((p) => p.id === Number(projectId));
    if (!project) throw new Error("Project not found");
    const milestone = project.milestones.find((m) => m.id === Number(milestoneId));
    if (!milestone) throw new Error("Milestone not found");
    milestone.done = !milestone.done;
    return project;
  });

export const sendMessage = ({ from, to, text }) =>
  update((state) => {
    const message = { id: Date.now(), from, to, text, date: Date.now() };
    state.messages.unshift(message);
    return message;
  });

export const getMessagesFor = (address) =>
  address
    ? read().messages.filter((m) => sameAddress(m.from, address) || sameAddress(m.to, address))
    : [];

export const requestFunding = ({ from, to }) =>
  update((state) => {
    const request = { id: Date.now(), from, to, date: Date.now() };
    state.requests.unshift(request);
    return request;
  });

export const getRequestsFrom = (address) =>
  address ? read().requests.filter((r) => sameAddress(r.from, address)) : [];

export const projectProgress = (project) => {
  if (!project || !project.milestones.length) return 0;
  const done = project.milestones.filter((m) => m.done).length;
  return Math.round((done / project.milestones.length) * 100);
};

export const fundingPercent = (project) => {
  if (!project || !project.goal) return 0;
  return Math.min(100, Math.round((project.funded / project.goal) * 100));
};
