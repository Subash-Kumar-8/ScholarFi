"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const request = require("supertest");
const { badRequest } = require("../src/errors");
const { asBodyAddress, investor, makeApp, scholar, signHeaders, stranger, txHash } = require("./helpers");

const projectBody = (owner, overrides = {}) => ({
  owner: asBodyAddress(owner),
  name: "ScholarFi Research Platform",
  description: "Transparent milestone-based funding for scholarly work.",
  githubLink: "https://github.com/example/project",
  category: "Blockchain",
  goal: 10,
  txHash: `0x${"a".repeat(64)}`,
  ...overrides,
});

test("GET /health reports service status", async () => {
  const { app, close } = await makeApp();
  const response = await request(app).get("/health").expect(200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.service, "scholarfi-api");
  await close();
});

test("GET endpoints return empty arrays on a fresh database", async () => {
  const { app, close } = await makeApp();
  for (const path of ["/projects", "/users", "/investments"]) {
    const response = await request(app).get(path).expect(200);
    assert.deepEqual(response.body, []);
  }
  // Messages/requests are wallet-scoped and require a signed request.
  const address = asBodyAddress(scholar);
  const messages = await request(app)
    .get(`/messages?address=${encodeURIComponent(address)}`)
    .set(await signHeaders(scholar, { scope: { method: "GET", path: "/messages", body: {} } }))
    .expect(200);
  assert.deepEqual(messages.body, []);
  const requests = await request(app)
    .get(`/requests?address=${encodeURIComponent(address)}`)
    .set(await signHeaders(scholar, { scope: { method: "GET", path: "/requests", body: {} } }))
    .expect(200);
  assert.deepEqual(requests.body, []);
  await close();
});

test("POST /users creates and updates a wallet profile", async () => {
  const { app, close } = await makeApp();
  const headers = await signHeaders(scholar);
  const profile = {
    address: asBodyAddress(scholar),
    name: "Jayabalakumaran",
    email: "jaya@example.com",
    role: "scholar",
    txHash: txHash("1"),
  };

  const created = await request(app).post("/users").set(headers).send(profile).expect(200);
  assert.equal(created.body.address, asBodyAddress(scholar));
  assert.equal(created.body.name, "Jayabalakumaran");

  const updated = await request(app).post("/users").set(headers).send({ ...profile, name: "Jaya Updated" }).expect(401);
  assert.equal(updated.body.error.code, "UNAUTHORIZED");

  const freshHeaders = await signHeaders(scholar);
  const final = await request(app).post("/users").set(freshHeaders).send({ ...profile, name: "Jaya Updated" }).expect(200);
  assert.equal(final.body.name, "Jaya Updated");
  const listed = await request(app).get("/users").expect(200);
  assert.equal(listed.body.length, 1);
  await close();
});

test("write endpoints require a valid wallet signature", async () => {
  const { app, close } = await makeApp();
  const body = {
    address: asBodyAddress(scholar),
    name: "No Signature",
    email: "n@example.com",
    role: "scholar",
    txHash: txHash("2"),
  };
  const response = await request(app).post("/users").send(body).expect(401);
  assert.equal(response.body.error.code, "UNAUTHORIZED");
  await close();
});

test("a signature cannot authorize a different wallet address", async () => {
  const { app, close } = await makeApp();
  const headers = await signHeaders(scholar);
  const body = {
    address: asBodyAddress(investor),
    name: "Impostor",
    email: "i@example.com",
    role: "investor",
    txHash: txHash("3"),
  };
  const response = await request(app).post("/users").set(headers).send(body).expect(403);
  assert.equal(response.body.error.code, "FORBIDDEN");
  await close();
});

test("expired signed statements are rejected", async () => {
  const { app, close } = await makeApp();
  const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const headers = await signHeaders(scholar, { issuedAt: stale });
  const body = {
    address: asBodyAddress(scholar),
    name: "Stale",
    email: "s@example.com",
    role: "scholar",
    txHash: txHash("4"),
  };
  const response = await request(app).post("/users").set(headers).send(body).expect(401);
  assert.match(response.body.error.message, /expired/i);
  await close();
});

test("POST /projects stores metadata with default milestones and is idempotent by tx hash", async () => {
  const { app, close } = await makeApp();
  const body = projectBody(scholar);
  const first = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(201);
  assert.equal(first.body.owner, asBodyAddress(scholar));
  assert.equal(first.body.milestones.length, 3);
  assert.equal(first.body.funded, 0);

  const second = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(200);
  assert.equal(second.body.id, first.body.id);

  const listed = await request(app).get("/projects").expect(200);
  assert.equal(listed.body.length, 1);
  await close();
});

test("only the project owner can add or toggle milestones", async () => {
  const { app, close } = await makeApp();
  const created = await request(app)
    .post("/projects")
    .set(await signHeaders(scholar))
    .send(projectBody(scholar))
    .expect(201);
  const projectId = created.body.id;

  const denied = await request(app)
    .post(`/projects/${projectId}/milestones`)
    .set(await signHeaders(stranger))
    .send({ title: "Unauthorized" })
    .expect(403);
  assert.equal(denied.body.error.code, "FORBIDDEN");

  const added = await request(app)
    .post(`/projects/${projectId}/milestones`)
    .set(await signHeaders(scholar))
    .send({ title: "Community pilot" })
    .expect(201);
  assert.equal(added.body.milestones.length, 4);

  const milestoneId = added.body.milestones[3].id;
  const toggled = await request(app)
    .post(`/projects/${projectId}/milestones/${milestoneId}/toggle`)
    .set(await signHeaders(scholar))
    .expect(200);
  assert.equal(toggled.body.milestones.find((m) => m.id === milestoneId).done, true);
  await close();
});

test("investments increase project funding and are idempotent by tx hash", async () => {
  const { app, close } = await makeApp();
  const created = await request(app)
    .post("/projects")
    .set(await signHeaders(scholar))
    .send(projectBody(scholar))
    .expect(201);
  const projectId = created.body.id;
  const investment = {
    projectId,
    investor: asBodyAddress(investor),
    amount: 2.5,
    txHash: `0x${"b".repeat(64)}`,
  };

  await request(app).post("/investments").set(await signHeaders(investor)).send(investment).expect(201);
  await request(app).post("/investments").set(await signHeaders(investor)).send(investment).expect(200);

  const projects = await request(app).get("/projects").expect(200);
  assert.equal(projects.body[0].funded, 2.5);

  const investments = await request(app).get("/investments").expect(200);
  assert.equal(investments.body.length, 1);
  assert.equal(investments.body[0].amount, 2.5);
  await close();
});

test("messages and requests are stored with the signer as sender", async () => {
  const { app, close } = await makeApp();
  const message = await request(app)
    .post("/messages")
    .set(await signHeaders(investor))
    .send({ to: asBodyAddress(scholar), text: "I would like to fund your research." })
    .expect(201);
  assert.equal(message.body.from, asBodyAddress(investor));
  assert.equal(message.body.to, asBodyAddress(scholar));

  const fundingRequest = await request(app)
    .post("/requests")
    .set(await signHeaders(scholar))
    .send({ to: asBodyAddress(investor) })
    .expect(201);
  assert.equal(fundingRequest.body.from, asBodyAddress(scholar));

  const messages = await request(app)
    .get(`/messages?address=${encodeURIComponent(asBodyAddress(investor))}`)
    .set(await signHeaders(investor, { scope: { method: "GET", path: "/messages", body: {} } }))
    .expect(200);
  const requests = await request(app)
    .get(`/requests?address=${encodeURIComponent(asBodyAddress(scholar))}`)
    .set(await signHeaders(scholar, { scope: { method: "GET", path: "/requests", body: {} } }))
    .expect(200);
  assert.equal(messages.body.length, 1);
  assert.equal(requests.body.length, 1);
  await close();
});

test("routes are available with and without the /api prefix", async () => {
  const { app, close } = await makeApp();
  await request(app).get("/api/projects").expect(200);
  await request(app).get("/api/health").expect(200);
  await close();
});

test("production-mode signatures must be scoped to the method, path and body", async () => {
  const { app, close } = await makeApp({ config: { requireScopedSignature: true } });
  const body = {
    address: asBodyAddress(scholar),
    name: "Scoped",
    email: "scoped@example.com",
    role: "scholar",
    txHash: txHash("5"),
  };

  const legacy = await request(app)
    .post("/users")
    .set(await signHeaders(scholar))
    .send(body)
    .expect(401);
  assert.match(legacy.body.error.message, /scope/i);

  const scoped = await request(app)
    .post("/api/users")
    .set(await signHeaders(scholar, { scope: { method: "POST", path: "/users", body } }))
    .send(body)
    .expect(200);
  assert.equal(scoped.body.name, "Scoped");

  const messageBody = { to: asBodyAddress(investor), text: "Hello" };
  const wrongRequest = await request(app)
    .post("/messages")
    .set(await signHeaders(scholar, { scope: { method: "POST", path: "/users", body } }))
    .send(messageBody)
    .expect(401);
  assert.match(wrongRequest.body.error.message, /not valid for this request/i);
  await close();
});

test("on-chain proof is required when configured and can set the project id", async () => {
  const calls = [];
  const verifier = {
    verify: async (kind, proof) => {
      calls.push({ kind, txHash: proof.txHash });
      if (kind === "project") return { chainProjectId: 7 };
      return {};
    },
  };
  const { app, close } = await makeApp({ config: { requireChainProof: true }, verifier });
  const body = projectBody(scholar, { txHash: txHash("6") });

  const created = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(201);
  assert.equal(created.body.id, 7);
  assert.deepEqual(calls, [{ kind: "project", txHash: body.txHash }]);
  await close();
});

test("a rejected on-chain proof does not create a database record", async () => {
  const verifier = {
    verify: async () => {
      throw badRequest("The on-chain transaction was not found or was not successful.");
    },
  };
  const { app, close } = await makeApp({ config: { requireChainProof: true }, verifier });
  const body = projectBody(scholar, { txHash: txHash("7") });

  const response = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(400);
  assert.match(response.body.error.message, /on-chain transaction/i);
  assert.equal((await request(app).get("/projects").expect(200)).body.length, 0);
  await close();
});

test("chain proof cannot be silently skipped in production mode", async () => {
  const { app, close } = await makeApp({ config: { requireChainProof: true } });
  const body = projectBody(scholar, { txHash: txHash("8") });

  const response = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(503);
  assert.equal(response.body.error.code, "SERVICE_UNAVAILABLE");
  await close();
});

test("POST /users accepts an idempotent registration without a new UserRegistered event", async () => {
  const verifier = {
    verify: async (kind, proof) => {
      assert.equal(kind, "user");
      assert.equal(String(proof.wallet).toLowerCase(), scholar.address.toLowerCase());
      return {};
    },
  };
  const { app, close } = await makeApp({
    config: { requireChainProof: true },
    verifier,
  });
  const body = {
    address: asBodyAddress(scholar),
    name: "Idempotent Scholar",
    email: "idempotent@example.com",
    role: "scholar",
    txHash: txHash("9"),
  };

  const created = await request(app)
    .post("/users")
    .set(await signHeaders(scholar, { scope: { method: "POST", path: "/users", body } }))
    .send(body)
    .expect(200);
  assert.equal(created.body.name, "Idempotent Scholar");
  assert.equal(created.body.address, asBodyAddress(scholar));

  const users = await request(app).get("/users").expect(200);
  assert.equal(users.body.length, 1);
  assert.equal(users.body[0].email, undefined);
  await close();
});

test("POST /users does not create a profile when registration proof fails", async () => {
  const { badRequest: proofError } = require("../src/errors");
  const verifier = {
    verify: async () => {
      throw proofError("The wallet is not registered on-chain.");
    },
  };
  const { app, close } = await makeApp({
    config: { requireChainProof: true },
    verifier,
  });
  const body = {
    address: asBodyAddress(scholar),
    name: "Unregistered Scholar",
    email: "unregistered@example.com",
    role: "scholar",
    txHash: txHash("a"),
  };

  const response = await request(app)
    .post("/users")
    .set(await signHeaders(scholar, { scope: { method: "POST", path: "/users", body } }))
    .send(body)
    .expect(400);
  assert.match(response.body.error.message, /not registered on-chain/i);
  assert.equal((await request(app).get("/users").expect(200)).body.length, 0);
  await close();
});
