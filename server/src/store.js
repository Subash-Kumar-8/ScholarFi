"use strict";

const { notFound } = require("./errors");

const DEFAULT_MILESTONES = ["Research phase", "Build & validate", "Final report"];

const asNumber = (value) => (value === null || value === undefined ? value : Number(value));

const withTransaction = async (db, task) => {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await task(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      /* the connection may already be closed */
    }
    throw error;
  } finally {
    client.release();
  }
};

const createStore = (db) => {
  const mapUser = (row) => ({
    address: row.address,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: asNumber(row.created_at),
    updatedAt: asNumber(row.updated_at),
  });

  const mapMilestone = (row) => ({ id: row.id, title: row.title, done: Boolean(row.done) });

  const mapProject = (row, milestones = []) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    githubLink: row.github_link,
    owner: row.owner,
    category: row.category,
    goal: asNumber(row.goal),
    funded: asNumber(row.funded),
    createdAt: asNumber(row.created_at),
    ...(row.tx_hash ? { txHash: row.tx_hash } : {}),
    milestones: milestones.map(mapMilestone),
  });

  const mapInvestment = (row) => ({
    id: row.id,
    projectId: row.project_id,
    investor: row.investor,
    amount: asNumber(row.amount),
    date: asNumber(row.date),
    ...(row.tx_hash ? { txHash: row.tx_hash } : {}),
  });

  const mapMessage = (row) => ({
    id: row.id,
    from: row.from_address,
    to: row.to_address,
    text: row.text,
    date: asNumber(row.date),
  });

  const mapRequest = (row) => ({
    id: row.id,
    from: row.from_address,
    to: row.to_address,
    date: asNumber(row.date),
  });

  const loadProject = async (executor, id) => {
    const { rows } = await executor.query("SELECT * FROM projects WHERE id = $1", [id]);
    if (!rows.length) return null;
    const milestoneResult = await executor.query(
      "SELECT * FROM milestones WHERE project_id = $1 ORDER BY id",
      [rows[0].id]
    );
    return mapProject(rows[0], milestoneResult.rows);
  };

  const milestonesFor = async (projectIds) => {
    if (!projectIds.length) return new Map();
    const placeholders = projectIds.map((_, index) => `$${index + 1}`).join(",");
    const { rows } = await db.query(
      `SELECT * FROM milestones WHERE project_id IN (${placeholders}) ORDER BY id`,
      projectIds
    );
    const grouped = new Map(projectIds.map((id) => [id, []]));
    for (const row of rows) grouped.get(row.project_id)?.push(row);
    return grouped;
  };

  const listUsers = async () => {
    const { rows } = await db.query("SELECT * FROM users ORDER BY created_at DESC, address");
    return rows.map(mapUser);
  };

  const getUser = async (address) => {
    const { rows } = await db.query("SELECT * FROM users WHERE address = $1", [address]);
    return rows.length ? mapUser(rows[0]) : null;
  };

  const upsertUser = async ({ address, name, email, role }) => {
    const now = Date.now();
    const { rows } = await db.query(
      `INSERT INTO users (address, name, email, role, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $5)
       ON CONFLICT (address) DO UPDATE SET
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         role = EXCLUDED.role,
         updated_at = EXCLUDED.updated_at
       RETURNING *`,
      [address, name, email, role, now]
    );
    return mapUser(rows[0]);
  };

  const listProjects = async ({ owner } = {}) => {
    const { rows } = owner
      ? await db.query("SELECT * FROM projects WHERE owner = $1 ORDER BY created_at DESC, id DESC", [owner])
      : await db.query("SELECT * FROM projects ORDER BY created_at DESC, id DESC");
    const grouped = await milestonesFor(rows.map((row) => row.id));
    return rows.map((row) => mapProject(row, grouped.get(row.id)));
  };

  const getProject = async (id) => loadProject(db, id);

  const createProject = async (data) =>
    withTransaction(db, async (client) => {
      const { owner, name, description, githubLink, category, goal, txHash, chainProjectId } = data;
      if (txHash) {
        const { rows } = await client.query("SELECT id FROM projects WHERE tx_hash = $1", [txHash]);
        if (rows.length) return { project: await loadProject(client, rows[0].id), created: false };
      }

      // An explicit NULL would violate the SERIAL primary key in PostgreSQL;
      // only include the id column when the chain supplies one.
      const useChainId = Number.isInteger(chainProjectId) && chainProjectId > 0;
      const columns = [
        "name",
        "description",
        "github_link",
        "owner",
        "category",
        "goal",
        "funded",
        "created_at",
        "tx_hash",
      ];
      const values = [name, description, githubLink, owner, category, goal, 0, Date.now(), txHash || null];
      if (useChainId) {
        columns.unshift("id");
        values.unshift(chainProjectId);
      }
      const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");

      let inserted;
      try {
        inserted = await client.query(
          `INSERT INTO projects (${columns.join(", ")})\n           VALUES (${placeholders})\n           RETURNING id`,
          values
        );
      } catch (error) {
        if (error.code === "23505" && txHash) {
          const { rows } = await client.query("SELECT id FROM projects WHERE tx_hash = $1", [txHash]);
          if (rows.length) return { project: await loadProject(client, rows[0].id), created: false };
        }
        throw error;
      }

      const projectId = inserted.rows[0].id;
      for (const title of DEFAULT_MILESTONES) {
        await client.query("INSERT INTO milestones (project_id, title) VALUES ($1, $2)", [projectId, title]);
      }
      return { project: await loadProject(client, projectId), created: true };
    });

  const addMilestone = async (projectId, title) => {
    const project = await getProject(projectId);
    if (!project) throw notFound("Project not found.");
    await db.query("INSERT INTO milestones (project_id, title) VALUES ($1, $2)", [projectId, title]);
    return getProject(projectId);
  };

  const toggleMilestone = async (projectId, milestoneId) => {
    const { rows } = await db.query(
      "SELECT id FROM milestones WHERE id = $1 AND project_id = $2",
      [milestoneId, projectId]
    );
    if (!rows.length) throw notFound("Milestone not found.");
    await db.query("UPDATE milestones SET done = NOT done WHERE id = $1", [milestoneId]);
    return getProject(projectId);
  };

  const listInvestments = async ({ investor, projectId } = {}) => {
    const clauses = [];
    const params = [];
    if (investor) {
      params.push(investor);
      clauses.push(`investor = $${params.length}`);
    }
    if (projectId !== undefined) {
      params.push(projectId);
      clauses.push(`project_id = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const { rows } = await db.query(
      `SELECT * FROM investments ${where} ORDER BY date DESC, id DESC`,
      params
    );
    return rows.map(mapInvestment);
  };

  const createInvestment = async (data) =>
    withTransaction(db, async (client) => {
      const { projectId, investor, amount, txHash } = data;
      const { rows: existingRows } = await client.query("SELECT * FROM investments WHERE tx_hash = $1", [txHash]);
      if (existingRows.length) return { investment: mapInvestment(existingRows[0]), created: false };

      let inserted;
      try {
        inserted = await client.query(
          `INSERT INTO investments (project_id, investor, amount, date, tx_hash)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [projectId, investor, amount, Date.now(), txHash]
        );
      } catch (error) {
        if (error.code === "23505") {
          const { rows } = await client.query("SELECT * FROM investments WHERE tx_hash = $1", [txHash]);
          if (rows.length) return { investment: mapInvestment(rows[0]), created: false };
        }
        throw error;
      }

      await client.query("UPDATE projects SET funded = funded + $1 WHERE id = $2", [amount, projectId]);
      return { investment: mapInvestment(inserted.rows[0]), created: true };
    });

  const listMessages = async ({ address } = {}) => {
    const { rows } = address
      ? await db.query(
          "SELECT * FROM messages WHERE from_address = $1 OR to_address = $1 ORDER BY date DESC, id DESC",
          [address]
        )
      : await db.query("SELECT * FROM messages ORDER BY date DESC, id DESC");
    return rows.map(mapMessage);
  };

  const createMessage = async ({ from, to, text }) => {
    const { rows } = await db.query(
      `INSERT INTO messages (from_address, to_address, text, date)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [from, to, text, Date.now()]
    );
    return mapMessage(rows[0]);
  };

  const listRequests = async ({ address } = {}) => {
    const { rows } = address
      ? await db.query("SELECT * FROM requests WHERE from_address = $1 ORDER BY date DESC, id DESC", [address])
      : await db.query("SELECT * FROM requests ORDER BY date DESC, id DESC");
    return rows.map(mapRequest);
  };

  const createRequest = async ({ from, to }) => {
    const { rows } = await db.query(
      `INSERT INTO requests (from_address, to_address, date)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [from, to, Date.now()]
    );
    return mapRequest(rows[0]);
  };

  const consumeSignature = async (signatureHash, expiresAt) =>
    withTransaction(db, async (client) => {
      await client.query("DELETE FROM used_signatures WHERE expires_at < $1", [Date.now()]);
      const { rows } = await client.query(
        "SELECT 1 FROM used_signatures WHERE signature_hash = $1",
        [signatureHash]
      );
      if (rows.length) return false;
      try {
        await client.query(
          "INSERT INTO used_signatures (signature_hash, expires_at) VALUES ($1, $2)",
          [signatureHash, expiresAt]
        );
        return true;
      } catch (error) {
        if (error.code === "23505") return false;
        throw error;
      }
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
