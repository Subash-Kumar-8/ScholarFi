"use strict";

const PREFIX = "rl:";

// A shared express-rate-limit store backed by PostgreSQL (Neon).
// Counters are stored in one table so every API replica sees the same hits.
const createPgRateLimitStore = ({ db } = {}) => {
  if (!db) throw new Error("A database pool is required for the rate limit store.");

  let windowMs = 900000;
  let cleanupCounter = 0;
  const keyFor = (key) => `${PREFIX}${key}`;

  const store = {
    prefix: PREFIX,
    localKeys: false,

    init(options) {
      if (Number.isFinite(options?.windowMs)) windowMs = options.windowMs;
    },

    async get(key) {
      const { rows } = await db.query(
        "SELECT count, reset_time FROM rate_limit_hits WHERE key = $1",
        [keyFor(key)]
      );
      if (!rows.length) return undefined;
      const resetTime = new Date(Number(rows[0].reset_time));
      if (resetTime.getTime() <= Date.now()) return undefined;
      return { totalHits: Number(rows[0].count), resetTime };
    },

    async increment(key) {
      const now = Date.now();
      const { rows } = await db.query(
        `INSERT INTO rate_limit_hits (key, count, reset_time)
         VALUES ($1, 1, $2)
         ON CONFLICT (key) DO UPDATE
           SET count = CASE WHEN rate_limit_hits.reset_time <= $3
                            THEN 1 ELSE rate_limit_hits.count + 1 END,
               reset_time = CASE WHEN rate_limit_hits.reset_time <= $3
                                 THEN $2 ELSE rate_limit_hits.reset_time END
         RETURNING count, reset_time`,
        [keyFor(key), now + windowMs, now]
      );

      // Opportunistic cleanup; one delete per hundred writes keeps the table bounded.
      if (cleanupCounter++ % 100 === 0) {
        try {
          await db.query("DELETE FROM rate_limit_hits WHERE reset_time < $1", [now]);
        } catch {
          /* cleanup is best-effort; limiting still works */
        }
      }

      return {
        totalHits: Number(rows[0].count),
        resetTime: new Date(Number(rows[0].reset_time)),
      };
    },

    async decrement(key) {
      await db.query(
        "UPDATE rate_limit_hits SET count = GREATEST(count - 1, 0) WHERE key = $1",
        [keyFor(key)]
      );
    },

    async resetKey(key) {
      await db.query("DELETE FROM rate_limit_hits WHERE key = $1", [keyFor(key)]);
    },

    async resetAll() {
      await db.query("DELETE FROM rate_limit_hits WHERE key LIKE $1", [`${PREFIX}%`]);
    },
  };

  return store;
};

module.exports = { createPgRateLimitStore, RATE_LIMIT_KEY_PREFIX: PREFIX };
