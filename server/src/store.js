"use strict";

const { notFound } = require("./errors");

const DEFAULT_MILESTONES = ["Research phase", "Build & validate", "Final report"];

const createStore = (db) => {
  const mapUser = (row) => ({
    address: row.address,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

  const mapMilestone = (row) => ({ id: row.id, title: row.title, done: Boolean(row.done) });

  const mapProject = (row, milestones = []) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    githubLink: row.github_link,
    owner: row.owner,
    category: row.category,
    goal: row.goal,
    funded: row.funded,
    createdAt: row.created_at,
    ...(row.tx_hash ? { txHash: row.tx_hash } : {}),
    milestones: milestones.map(mapMilestone),
  });

  const mapInvestment = (row) => ({
    id: row.id,
    projectId: row.project_id,
    investor: row.investor,
    amount: row.amount,
    date: row.date,
    ...(row.tx_hash ? { txHash: row.tx_hash } : {}),
  });

  const mapMessage = (row) => ({
    id: row.id,
    from: row.from_address,
    to: row.to_address,
    text: row.text,
    date: row.date,
  });

  const mapRequest = (row) => ({
    id: row.id,
    from: row.from_address,
    to: row.to_address,
    date: row.date,
  });

  const milestonesFor = (projectIds) => {
    if (!projectIds.length) return new Map();
    const placeholders = projectIds.map(() => "?").join(",");
    const rows = db
      .prepare(`SELECT * FROM milestones WHERE project_id IN (${placeholders}) ORDER BY id`)
      .all(...projectIds);
    const grouped = new Map(projectIds.map((id) => [id, []]));
    for (const row of rows) grouped.get(row.project_id)?.push(row);
    return grouped;
  };

  const listUsers = () => db.prepare("SELECT * FROM users ORDER BY created_at DESC, address").all().map(mapUser);

  const getUser = (address) => {
    const row = db.prepare("SELECT * FROM users WHERE address = ?").get(address);
    return row ? mapUser(row) : null;
  };

  const upsertUser = ({ address, name, email, role }) => {
    const now = Date.now();
    db.prepare(
      `INSERT INTO users (address, name, email, role, created_at, updated_at)
       VALUES (@address, @name, @email, @role, @now, @now)
       ON CONFLICT(address) DO UPDATE SET
         name = excluded.name,
         email = excluded.email,
         role = excluded.role,
         updated_at = excluded.updated_at`
    ).run({ address, name, email, role, now });
    return getUser(address);
  };

  const listProjects = ({ owner } = {}) => {
    const rows = owner
      ? db.prepare("SELECT * FROM projects WHERE owner = ? ORDER BY created_at DESC, id DESC").all(owner)
      : db.prepare("SELECT * FROM projects ORDER BY created_at DESC, id DESC").all();
    const grouped = milestonesFor(rows.map((row) => row.id));
    return rows.map((row) => mapProject(row, grouped.get(row.id)));
  };

  const getProject = (id) => {
    const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
    if (!row) return null;
    const milestones = db.prepare("SELECT * FROM milestones WHERE project_id = ? ORDER BY id").all(row.id);
    return mapProject(row, milestones);
  };

  const createProject = db.transaction((data) => {
    const { owner, name, description, githubLink, category, goal, txHash } = data;
    if (txHash) {
      const existing = db.prepare("SELECT id FROM projects WHERE tx_hash = ?").get(txHash);
      if (existing) return { project: getProject(existing.id), created: false };
    }
    const info = db
      .prepare(
        `INSERT INTO projects (name, description, github_link, owner, category, goal, funded, created_at, tx_hash)
         VALUES (@name, @description, @githubLink, @owner, @category, @goal, 0, @now, @txHash)`
      )
      .run({ ...data, now: Date.now(), txHash: txHash || null });
    const insertMilestone = db.prepare("INSERT INTO milestones (project_id, title) VALUES (?, ?)");
    for (const title of DEFAULT_MILESTONES) insertMilestone.run(info.lastInsertRowid, title);
    return { project: getProject(info.lastInsertRowid), created: true };
  });

  const addMilestone = (projectId, title) => {
    const project = getProject(projectId);
    if (!project) throw notFound("Project not found.");
    db.prepare("INSERT INTO milestones (project_id, title) VALUES (?, ?)").run(projectId, title);
    return getProject(projectId);
  };

  const toggleMilestone = (projectId, milestoneId) => {
    const milestone = db
      .prepare("SELECT id FROM milestones WHERE id = ? AND project_id = ?")
      .get(milestoneId, projectId);
    if (!milestone) throw notFound("Milestone not found.");
    db.prepare("UPDATE milestones SET done = 1 - done WHERE id = ?").run(milestoneId);
    return getProject(projectId);
  };

  const listInvestments = ({ investor, projectId } = {}) => {
    const clauses = [];
    const params = [];
    if (investor) {
      clauses.push("investor = ?");
      params.push(investor);
    }
    if (projectId !== undefined) {
      clauses.push("project_id = ?");
      params.push(projectId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return db
      .prepare(`SELECT * FROM investments ${where} ORDER BY date DESC, id DESC`)
      .all(...params)
      .map(mapInvestment);
  };

  const createInvestment = db.transaction((data) => {
    const { projectId, investor, amount, txHash } = data;
    if (txHash) {
      const existing = db.prepare("SELECT * FROM investments WHERE tx_hash = ?").get(txHash);
      if (existing) return { investment: mapInvestment(existing), created: false };
    }
    const info = db
      .prepare(
        `INSERT INTO investments (project_id, investor, amount, date, tx_hash)
         VALUES (@projectId, @investor, @amount, @now, @txHash)`
      )
      .run({ ...data, now: Date.now(), txHash: txHash || `local-${Date.now()}-${Math.random()}` });
    db.prepare("UPDATE projects SET funded = ROUND(funded + ?, 6) WHERE id = ?").run(amount, projectId);
    return { investment: mapInvestment(db.prepare("SELECT * FROM investments WHERE id = ?").get(info.lastInsertRowid)), created: true };
  });

  const listMessages = ({ address } = {}) => {
    const rows = address
      ? db
          .prepare("SELECT * FROM messages WHERE from_address = ? OR to_address = ? ORDER BY date DESC, id DESC")
          .all(address, address)
      : db.prepare("SELECT * FROM messages ORDER BY date DESC, id DESC").all();
    return rows.map(mapMessage);
  };

  const createMessage = ({ from, to, text }) => {
    const now = Date.now();
    const info = db
      .prepare("INSERT INTO messages (from_address, to_address, text, date) VALUES (?, ?, ?, ?)")
      .run(from, to, text, now);
    return mapMessage(db.prepare("SELECT * FROM messages WHERE id = ?").get(info.lastInsertRowid));
  };

  const listRequests = ({ address } = {}) => {
    const rows = address
      ? db.prepare("SELECT * FROM requests WHERE from_address = ? ORDER BY date DESC, id DESC").all(address)
      : db.prepare("SELECT * FROM requests ORDER BY date DESC, id DESC").all();
    return rows.map(mapRequest);
  };

  const createRequest = ({ from, to }) => {
    const now = Date.now();
    const info = db.prepare("INSERT INTO requests (from_address, to_address, date) VALUES (?, ?, ?)").run(from, to, now);
    return mapRequest(db.prepare("SELECT * FROM requests WHERE id = ?").get(info.lastInsertRowid));
  };

  const consumeSignature = db.transaction((signatureHash, expiresAt) => {
    db.prepare("DELETE FROM used_signatures WHERE expires_at < ?").run(Date.now());
    if (db.prepare("SELECT 1 FROM used_signatures WHERE signature_hash = ?").get(signatureHash)) return false;
    db.prepare("INSERT INTO used_signatures (signature_hash, expires_at) VALUES (?, ?)").run(
      signatureHash,
      expiresAt
    );
    return true;
  });

  return {
    db,
    listUsers,
    getUser,
    upsertUser,
    listProjects,
    getProject,
    createProject,
    addMilestone,
    toggleMilestone,
    listInvestments,
    createInvestment,
    listMessages,
    createMessage,
    listRequests,
    createRequest,
    consumeSignature,
  };
};

module.exports = { createStore };
