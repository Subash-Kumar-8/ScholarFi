"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const request = require("supertest");
const { asBodyAddress, investor, makeApp, signHeaders } = require("./helpers");

const profileBody = () => ({
  address: asBodyAddress(investor),
  name: "Rate Limited User",
  email: "rate-limit@example.com",
  role: "investor",
  txHash: `0x${"a".repeat(64)}`,
});

const postProfile = async (app, offset) => {
  const issuedAt = new Date(Date.now() + offset).toISOString();
  return request(app).post("/users").set(await signHeaders(investor, { issuedAt })).send(profileBody());
};

test("write rate limit is enforced across requests", async () => {
  const { app, close } = await makeApp({ config: { rateLimitWrites: 2, rateLimitWindowMs: 60000 } });

  assert.equal((await postProfile(app, 0)).status, 200);
  assert.equal((await postProfile(app, 1)).status, 200);
  assert.equal((await postProfile(app, 2)).status, 429);

  await app.locals.rateLimitStore.resetAll();
  await close();
});

test("rate limit counter resets after its window", async () => {
  const { app, db, close } = await makeApp({ config: { rateLimitWrites: 1, rateLimitWindowMs: 60000 } });

  assert.equal((await postProfile(app, 0)).status, 200);
  assert.equal((await postProfile(app, 1)).status, 429);

  await db.query("UPDATE rate_limit_hits SET reset_time = $1", [Date.now() - 1]);

  assert.equal((await postProfile(app, 2)).status, 200);
  await close();
});

test("rate limit state is shared by stores using the same database", async () => {
  const { app, db, close } = await makeApp({ config: { rateLimitWrites: 1, rateLimitWindowMs: 60000 } });
  const { createPgRateLimitStore, RATE_LIMIT_KEY_PREFIX } = require("../src/rateLimit");
  const secondStore = createPgRateLimitStore({ db });
  secondStore.init({ windowMs: 60000 });

  assert.equal((await postProfile(app, 0)).status, 200);

  const { rows } = await db.query("SELECT key, count FROM rate_limit_hits");
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].count), 1);

  const sharedKey = rows[0].key.slice(RATE_LIMIT_KEY_PREFIX.length);
  const info = await secondStore.get(sharedKey);
  assert.ok(info);
  assert.equal(info.totalHits, 1);

  await close();
});
