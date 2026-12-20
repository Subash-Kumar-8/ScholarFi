"use strict";

const express = require("express");
const { forbidden, notFound, badRequest, asyncHandler } = require("./errors");
const { address, validateBody, validateParams } = require("./validation");

const ensureSelf = (claim, wallet, label) => {
  if (claim.toLowerCase() !== wallet.toLowerCase()) {
    throw forbidden(`The ${label} must match the connected wallet.`);
  }
};

const ensureOwner = (project, wallet) => {
  if (!project) throw notFound("Project not found.");
  ensureSelf(project.owner, wallet, "project owner");
};

const queryAddress = (value) => {
  if (!value) return undefined;
  const parsed = address.safeParse(String(value));
  return parsed.success ? parsed.data : undefined;
};

const createRouter = ({ store, walletAuth, version }) => {
  const router = express.Router();

  router.get("/health", (req, res) => {
    res.json({ ok: true, service: "scholarfi-api", version, time: new Date().toISOString() });
  });

  router.get("/projects", (req, res) => {
    res.json(store.listProjects({ owner: queryAddress(req.query.owner) }));
  });

  router.get("/users", (req, res) => res.json(store.listUsers()));

  router.get("/investments", (req, res) => {
    const projectId = req.query.projectId ? Number(req.query.projectId) : undefined;
    if (req.query.projectId && (!Number.isInteger(projectId) || projectId <= 0)) {
      throw badRequest("Invalid projectId filter.");
    }
    res.json(store.listInvestments({ investor: queryAddress(req.query.investor), projectId }));
  });

  router.get("/messages", (req, res) => {
    res.json(store.listMessages({ address: queryAddress(req.query.address) }));
  });

  router.get("/requests", (req, res) => {
    res.json(store.listRequests({ address: queryAddress(req.query.address) }));
  });

  router.post("/users", walletAuth, validateBody("user"), asyncHandler(async (req, res) => {
    const { address: claimed, name, email, role } = req.body;
    ensureSelf(claimed, req.wallet, "profile address");
    res.status(200).json(store.upsertUser({ address: req.wallet, name, email, role }));
  }));

  router.post("/projects", walletAuth, validateBody("project"), asyncHandler(async (req, res) => {
    const { owner, ...data } = req.body;
    ensureSelf(owner, req.wallet, "project owner");
    const result = store.createProject({ ...data, owner: req.wallet });
    res.status(result.created ? 201 : 200).json(result.project);
  }));

  router.post("/investments", walletAuth, validateBody("investment"), asyncHandler(async (req, res) => {
    const { investor, ...data } = req.body;
    ensureSelf(investor, req.wallet, "investor address");
    if (!store.getProject(data.projectId)) throw notFound("Project not found.");
    const result = store.createInvestment({ ...data, investor: req.wallet });
    res.status(result.created ? 201 : 200).json(result.investment);
  }));

  router.post(
    "/projects/:id/milestones",
    walletAuth,
    validateParams("projectParams"),
    validateBody("milestone"),
    asyncHandler(async (req, res) => {
      ensureOwner(store.getProject(req.params.id), req.wallet);
      res.status(201).json(store.addMilestone(req.params.id, req.body.title));
    })
  );

  router.post(
    "/projects/:id/milestones/:milestoneId/toggle",
    walletAuth,
    validateParams("milestoneParams"),
    asyncHandler(async (req, res) => {
      ensureOwner(store.getProject(req.params.id), req.wallet);
      res.json(store.toggleMilestone(req.params.id, req.params.milestoneId));
    })
  );

  router.post("/messages", walletAuth, validateBody("message"), asyncHandler(async (req, res) => {
    res.status(201).json(store.createMessage({ from: req.wallet, to: req.body.to, text: req.body.text }));
  }));

  router.post("/requests", walletAuth, validateBody("request"), asyncHandler(async (req, res) => {
    res.status(201).json(store.createRequest({ from: req.wallet, to: req.body.to }));
  }));

  return router;
};

module.exports = { createRouter };
