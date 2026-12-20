"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const request = require("supertest");
const { asBodyAddress, investor, makeApp, scholar, signHeaders, stranger } = require("./helpers");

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
  const { app, db } = makeApp();
  const response = await request(app).get("/health").expect(200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.service, "scholarfi-api");
  db.close();
});

test("GET endpoints return empty arrays on a fresh database", async () => {
  const { app, db } = makeApp();
  for (const path of ["/projects", "/users", "/investments", "/messages", "/requests"]) {
    const response = await request(app).get(path).expect(200);
    assert.deepEqual(response.body, []);
  }
  db.close();
});

test("POST /users creates and updates a wallet profile", async () => {
  const { app, db } = makeApp();
  const headers = await signHeaders(scholar);
  const profile = { address: asBodyAddress(scholar), name: "Jayabalakumaran", email: "jaya@example.com", role: "scholar" };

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
  db.close();
});

test("write endpoints require a valid wallet signature", async () => {
  const { app, db } = makeApp();
  const body = { address: asBodyAddress(scholar), name: "No Signature", email: "n@example.com", role: "scholar" };
  const response = await request(app).post("/users").send(body).expect(401);
  assert.equal(response.body.error.code, "UNAUTHORIZED");
  db.close();
});

test("a signature cannot authorize a different wallet address", async () => {
  const { app, db } = makeApp();
  const headers = await signHeaders(scholar);
  const body = { address: asBodyAddress(investor), name: "Impostor", email: "i@example.com", role: "investor" };
  const response = await request(app).post("/users").set(headers).send(body).expect(403);
  assert.equal(response.body.error.code, "FORBIDDEN");
  db.close();
});

test("expired signed statements are rejected", async () => {
  const { app, db } = makeApp();
  const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const headers = await signHeaders(scholar, { issuedAt: stale });
  const body = { address: asBodyAddress(scholar), name: "Stale", email: "s@example.com", role: "scholar" };
  const response = await request(app).post("/users").set(headers).send(body).expect(401);
  assert.match(response.body.error.message, /expired/i);
  db.close();
});

test("POST /projects stores metadata with default milestones and is idempotent by tx hash", async () => {
  const { app, db } = makeApp();
  const body = projectBody(scholar);
  const first = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(201);
  assert.equal(first.body.owner, asBodyAddress(scholar));
  assert.equal(first.body.milestones.length, 3);
  assert.equal(first.body.funded, 0);

  const second = await request(app).post("/projects").set(await signHeaders(scholar)).send(body).expect(200);
  assert.equal(second.body.id, first.body.id);

  const listed = await request(app).get("/projects").expect(200);
  assert.equal(listed.body.length, 1);
  db.close();
});

test("only the project owner can add or toggle milestones", async () => {
  const { app, db } = makeApp();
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
  db.close();
});

test("investments increase project funding and are idempotent by tx hash", async () => {
  const { app, db } = makeApp();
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
  db.close();
});

test("messages and requests are stored with the signer as sender", async () => {
  const { app, db } = makeApp();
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

  const messages = await request(app).get("/messages").expect(200);
  const requests = await request(app).get("/requests").expect(200);
  assert.equal(messages.body.length, 1);
  assert.equal(requests.body.length, 1);
  db.close();
});

test("routes are available with and without the /api prefix", async () => {
  const { app, db } = makeApp();
  await request(app).get("/api/projects").expect(200);
  await request(app).get("/api/health").expect(200);
  db.close();
});
