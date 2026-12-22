
"use strict";

const { utils } = require("ethers");
const { notFound, badRequest } = require("./errors");

const DEFAULT_MILESTONES = [
  "Research phase",
  "Build & validate",
  "Final report",
];

const asNumber = (value) =>
  value === null || value === undefined ? value : Number(value);

const formatWei = (wei) => utils.formatEther(String(wei));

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
    } catch {
      // The connection may already be closed.
    }

    throw error;
  } finally {
    client.release();
  }
};

// Atomically claims a transaction hash for exactly one operation.
const claimTransactionProof = async (
  client,
  { txHash, kind, recordKey }
) => {
  if (!txHash) return true;

  // Pre-check also keeps replay detection accurate on lightweight PG
  // emulators; the atomic insert below enforces it on real PostgreSQL.
  const prior = await client.query(
    `SELECT kind, record_key
     FROM transaction_proofs
     WHERE tx_hash = $1`,
    [txHash]
  );

  if (prior.rows.length) {
    const proof = prior.rows[0];

    if (
      proof.kind !== kind ||
      proof.record_key !== String(recordKey)
    ) {
      throw badRequest(
        "This transaction hash has already been used for another operation."
      );
    }

    return false;
  }

  const inserted = await client.query(
    `INSERT INTO transaction_proofs
       (tx_hash, kind, record_key, created_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tx_hash) DO NOTHING
     RETURNING tx_hash`,
    [txHash, kind, String(recordKey), Date.now()]
  );

  if (inserted.rows.length) return true;

  const existing = await client.query(
    `SELECT kind, record_key
     FROM transaction_proofs
     WHERE tx_hash = $1`,
    [txHash]
  );

  if (!existing.rows.length) {
    throw badRequest("Unable to claim the transaction proof.");
  }

  const proof = existing.rows[0];

  if (
    proof.kind !== kind ||
    proof.record_key !== String(recordKey)
  ) {
    throw badRequest(
      "This transaction hash has already been used for another operation."
    );
  }

  return false;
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

  const mapMilestone = (row) => ({
    id: row.id,
    title: row.title,
    done: Boolean(row.done),
  });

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
    amountWei: String(row.amount_wei),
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
    const { rows } = await executor.query(
      "SELECT * FROM projects WHERE id = $1",
      [id]
    );

    if (!rows.length) return null;

    const milestoneResult = await executor.query(
      "SELECT * FROM milestones WHERE project_id = $1 ORDER BY id",
      [rows[0].id]
    );

    return mapProject(rows[0], milestoneResult.rows);
  };

  const milestonesFor = async (projectIds) => {
    if (!projectIds.length) return new Map();

    const placeholders = projectIds
      .map((_, index) => `$${index + 1}`)
      .join(",");

    const { rows } = await db.query(
      `SELECT * FROM milestones
       WHERE project_id IN (${placeholders})
       ORDER BY id`,
      projectIds
    );

    const grouped = new Map(
      projectIds.map((id) => [id, []])
    );

    for (const row of rows) {
      grouped.get(row.project_id)?.push(row);
    }

    return grouped;
  };

  const listUsers = async () => {
    const { rows } = await db.query(
      "SELECT * FROM users ORDER BY created_at DESC, address"
    );

    return rows.map(mapUser);
  };

  const getUser = async (address) => {
    const { rows } = await db.query(
      "SELECT * FROM users WHERE address = $1",
      [address]
    );

    return rows.length ? mapUser(rows[0]) : null;
  };

  const upsertUser = async ({
    address,
    name,
    email,
    role,
    txHash,
  }) =>
    withTransaction(db, async (client) => {
      // A registration transaction can backfill and later update the same
      // wallet's profile. On-chain proof is verified by the chain verifier
      // (event.user === wallet) and replay is blocked by signature consumption,
      // so the tx hash must not be burned here like a one-time record write.
      const now = Date.now();

      const { rows } = await client.query(
        `INSERT INTO users
           (address, name, email, role, created_at, updated_at)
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
    });

  const listProjects = async ({ owner } = {}) => {
    const { rows } = owner
      ? await db.query(
          `SELECT * FROM projects
           WHERE owner = $1
           ORDER BY created_at DESC, id DESC`,
          [owner]
        )
      : await db.query(
          "SELECT * FROM projects ORDER BY created_at DESC, id DESC"
        );

    const grouped = await milestonesFor(
      rows.map((row) => row.id)
    );

    return rows.map((row) =>
      mapProject(row, grouped.get(row.id))
    );
  };

  const getProject = async (id) => loadProject(db, id);

  const createProject = async (data) =>
    withTransaction(db, async (client) => {
      const {
        owner,
        name,
        description,
        githubLink,
        category,
        goal,
        txHash,
        chainProjectId,
      } = data;

      // Preserve idempotency for a previously recorded project transaction.
      if (txHash) {
        const existing = await client.query(
          "SELECT * FROM projects WHERE tx_hash = $1",
          [txHash]
        );

        if (existing.rows.length) {
          const row = existing.rows[0];

          if (
            row.owner.toLowerCase() !== owner.toLowerCase() ||
            row.name !== name ||
            row.description !== description ||
            row.github_link !== githubLink
          ) {
            throw badRequest(
              "This transaction hash is already associated with different project data."
            );
          }

          // The existing project row with this tx hash already proves
          // idempotency; do not re-claim the proof under a different key.
          return {
            project: await loadProject(client, row.id),
            created: false,
          };
        }
      }

      const useChainId =
        Number.isSafeInteger(chainProjectId) &&
        chainProjectId > 0;

      if (useChainId && txHash) {
        const claimed = await claimTransactionProof(client, {
          txHash,
          kind: "project",
          recordKey: chainProjectId,
        });

        if (!claimed) {
          const existing = await client.query(
            "SELECT * FROM projects WHERE tx_hash = $1",
            [txHash]
          );

          if (existing.rows.length) {
            return {
              project: await loadProject(
                client,
                existing.rows[0].id
              ),
              created: false,
            };
          }

          throw badRequest(
            "This project transaction has already been used."
          );
        }
      } else if (txHash) {
        // Development mode may not provide an on-chain project ID.
        const claimed = await claimTransactionProof(client, {
          txHash,
          kind: "project",
          recordKey: txHash,
        });

        if (!claimed) {
          throw badRequest(
            "This project transaction has already been used."
          );
        }
      }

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

      const values = [
        name,
        description,
        githubLink,
        owner,
        category,
        goal,
        0,
        Date.now(),
        txHash || null,
      ];

      if (useChainId) {
        columns.unshift("id");
        values.unshift(chainProjectId);
      }

      const placeholders = values
        .map((_, index) => `$${index + 1}`)
        .join(", ");

      const inserted = await client.query(
        `INSERT INTO projects (${columns.join(", ")})
         VALUES (${placeholders})
         ON CONFLICT (tx_hash) DO NOTHING
         RETURNING id`,
        values
      );

      if (!inserted.rows.length) {
        const existing = await client.query(
          "SELECT id FROM projects WHERE tx_hash = $1",
          [txHash]
        );

        if (!existing.rows.length) {
          throw badRequest(
            "The project could not be recorded."
          );
        }

        return {
          project: await loadProject(
            client,
            existing.rows[0].id
          ),
          created: false,
        };
      }

      const projectId = inserted.rows[0].id;

      // Explicit on-chain IDs must not leave the SERIAL sequence behind.
      if (useChainId) {
        await client.query(
          `SELECT setval(
             pg_get_serial_sequence('projects', 'id'),
             GREATEST(
               COALESCE((SELECT MAX(id) FROM projects), 1),
               1
             ),
             TRUE
           )`
        );
      }

      for (const title of DEFAULT_MILESTONES) {
        await client.query(
          `INSERT INTO milestones (project_id, title)
           VALUES ($1, $2)`,
          [projectId, title]
        );
      }

      return {
        project: await loadProject(client, projectId),
        created: true,
      };
    });

  const addMilestone = async (projectId, title) => {
    const project = await getProject(projectId);

    if (!project) throw notFound("Project not found.");

    await db.query(
      `INSERT INTO milestones (project_id, title)
       VALUES ($1, $2)`,
      [projectId, title]
    );

    return getProject(projectId);
  };

  const toggleMilestone = async (projectId, milestoneId) => {
    const { rows } = await db.query(
      `UPDATE milestones
       SET done = NOT done
       WHERE id = $1 AND project_id = $2
       RETURNING id`,
      [milestoneId, projectId]
    );

    if (!rows.length) {
      throw notFound("Milestone not found.");
    }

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

    const where = clauses.length
      ? `WHERE ${clauses.join(" AND ")}`
      : "";

    const { rows } = await db.query(
      `SELECT * FROM investments
       ${where}
       ORDER BY date DESC, id DESC`,
      params
    );

    return rows.map(mapInvestment);
  };

  const createInvestment = async (data) =>
    withTransaction(db, async (client) => {
      const {
        projectId,
        investor,
        amount,
        amountWei,
        txHash,
      } = data;

      if (!txHash) {
        throw badRequest(
          "A transaction hash is required for an investment."
        );
      }

      // Use the amount decoded from the verified blockchain event.
      // The fallback supports development mode when proof verification is disabled.
      let exactWei;

      try {
        exactWei = amountWei
          ? String(amountWei)
          : utils.parseEther(String(amount)).toString();

        if (!/^[1-9]\d*$/.test(exactWei)) {
          throw new Error("Invalid wei amount.");
        }
      } catch {
        throw badRequest("Invalid investment amount.");
      }

      const exactAmount = formatWei(exactWei);

      const { rows: projectRows } = await client.query(
        "SELECT id FROM projects WHERE id = $1",
        [projectId]
      );

      if (!projectRows.length) {
        throw notFound("Project not found.");
      }

      const recordKey = `${projectId}:${investor.toLowerCase()}`;

      const claimed = await claimTransactionProof(client, {
        txHash,
        kind: "investment",
        recordKey,
      });

      if (!claimed) {
        const existing = await client.query(
          "SELECT * FROM investments WHERE tx_hash = $1",
          [txHash]
        );

        if (!existing.rows.length) {
          throw badRequest(
            "This investment transaction has already been used."
          );
        }

        const row = existing.rows[0];

        if (
          row.project_id !== Number(projectId) ||
          row.investor.toLowerCase() !== investor.toLowerCase() ||
          String(row.amount_wei) !== exactWei
        ) {
          throw badRequest(
            "This transaction hash is already associated with different investment details."
          );
        }

        return {
          investment: mapInvestment(row),
          created: false,
        };
      }

      const inserted = await client.query(
        `INSERT INTO investments
           (project_id, investor, amount, amount_wei, date, tx_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (tx_hash) DO NOTHING
         RETURNING *`,
        [
          projectId,
          investor,
          exactAmount,
          exactWei,
          Date.now(),
          txHash,
        ]
      );

      if (!inserted.rows.length) {
        const existing = await client.query(
          "SELECT * FROM investments WHERE tx_hash = $1",
          [txHash]
        );

        if (!existing.rows.length) {
          throw badRequest(
            "The investment could not be recorded."
          );
        }

        const row = existing.rows[0];

        if (
          row.project_id !== Number(projectId) ||
          row.investor.toLowerCase() !== investor.toLowerCase() ||
          String(row.amount_wei) !== exactWei
        ) {
          throw badRequest(
            "This transaction hash is already associated with different investment details."
          );
        }

        return {
          investment: mapInvestment(row),
          created: false,
        };
      }

      await client.query(
        `UPDATE projects
         SET funded = funded + $1
         WHERE id = $2`,
        [exactAmount, projectId]
      );

      return {
        investment: mapInvestment(inserted.rows[0]),
        created: true,
      };
    });

  const listMessages = async ({ address } = {}) => {
    const { rows } = address
      ? await db.query(
          `SELECT * FROM messages
           WHERE from_address = $1 OR to_address = $1
           ORDER BY date DESC, id DESC`,
          [address]
        )
      : await db.query(
          "SELECT * FROM messages ORDER BY date DESC, id DESC"
        );

    return rows.map(mapMessage);
  };

  const createMessage = async ({ from, to, text }) => {
    const { rows } = await db.query(
      `INSERT INTO messages
         (from_address, to_address, text, date)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [from, to, text, Date.now()]
    );

    return mapMessage(rows[0]);
  };

  const listRequests = async ({ address } = {}) => {
    const { rows } = address
      ? await db.query(
          `SELECT * FROM requests
           WHERE from_address = $1
           ORDER BY date DESC, id DESC`,
          [address]
        )
      : await db.query(
          "SELECT * FROM requests ORDER BY date DESC, id DESC"
        );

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

  // Atomic replay protection for wallet signatures.
  const consumeSignature = async (signatureHash, expiresAt) => {
    await db.query(
      "DELETE FROM used_signatures WHERE expires_at < $1",
      [Date.now()]
    );

    // Pre-check also keeps replay protection accurate on lightweight PG
    // emulators; the atomic upsert below enforces it on real PostgreSQL.
    const existing = await db.query(
      "SELECT 1 FROM used_signatures WHERE signature_hash = $1",
      [signatureHash]
    );
    if (existing.rows.length) return false;

    const { rows } = await db.query(
      `INSERT INTO used_signatures (signature_hash, expires_at)
       VALUES ($1, $2)
       ON CONFLICT (signature_hash) DO NOTHING
       RETURNING signature_hash`,
      [signatureHash, expiresAt]
    );

    return rows.length === 1;
  };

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
