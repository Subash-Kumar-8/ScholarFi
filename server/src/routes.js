
"use strict";

const express = require("express");
const { consumeRequest } = require("./auth");
const {
  forbidden,
  notFound,
  badRequest,
  unavailable,
  asyncHandler,
} = require("./errors");
const {
  address,
  validateBody,
  validateParams,
} = require("./validation");

const ensureSelf = (claim, wallet, label) => {
  if (
    String(claim || "").toLowerCase() !==
    String(wallet || "").toLowerCase()
  ) {
    throw forbidden(
      `The ${label} must match the connected wallet.`
    );
  }
};

const ensureOwner = (project, wallet) => {
  if (!project) throw notFound("Project not found.");

  ensureSelf(project.owner, wallet, "project owner");
};

const queryAddress = (
  value,
  label,
  { required = false } = {}
) => {
  if (!value) {
    if (required) {
      throw badRequest(`Provide a ${label}.`);
    }

    return undefined;
  }

  const parsed = address.safeParse(String(value));

  if (!parsed.success) {
    throw badRequest(`Invalid ${label}.`);
  }

  return parsed.data;
};

const publicUser = ({ email, ...user }) => user;

const createRouter = ({
  store,
  walletAuth,
  version,
  config = {},
  verifier,
}) => {
  const router = express.Router();

  const requireProof = async (kind, req) => {
    if (!config.requireChainProof) return {};

    if (!verifier) {
      throw unavailable(
        "On-chain verification is not configured."
      );
    }

    return verifier.verify(kind, {
      txHash: req.body.txHash,
      wallet: req.wallet,
      body: req.body,
    });
  };

  router.get("/health", (req, res) => {
    res.json({
      ok: true,
      service: "scholarfi-api",
      version,
      time: new Date().toISOString(),
    });
  });

  router.get(
    "/projects",
    asyncHandler(async (req, res) => {
      res.json(
        await store.listProjects({
          owner: queryAddress(
            req.query.owner,
            "owner address"
          ),
        })
      );
    })
  );

  // Public directory data intentionally excludes email addresses.
  router.get(
    "/users",
    asyncHandler(async (req, res) => {
      res.json(
        (await store.listUsers()).map(publicUser)
      );
    })
  );

  router.get(
    "/users/me",
    walletAuth,
    asyncHandler(async (req, res) => {
      await consumeRequest(req);

      const user = await store.getUser(req.wallet);

      if (!user) {
        throw notFound("Profile not found.");
      }

      res.json(user);
    })
  );

  router.get(
    "/investments",
    asyncHandler(async (req, res) => {
      const projectId = req.query.projectId
        ? Number(req.query.projectId)
        : undefined;

      if (
        req.query.projectId &&
        (!Number.isSafeInteger(projectId) || projectId <= 0)
      ) {
        throw badRequest("Invalid projectId filter.");
      }

      res.json(
        await store.listInvestments({
          investor: queryAddress(
            req.query.investor,
            "investor address"
          ),
          projectId,
        })
      );
    })
  );

  router.get(
    "/messages",
    walletAuth,
    asyncHandler(async (req, res) => {
      const filter = queryAddress(
        req.query.address,
        "wallet address",
        { required: true }
      );

      ensureSelf(filter, req.wallet, "wallet address");

      await consumeRequest(req);

      res.json(
        await store.listMessages({
          address: req.wallet,
        })
      );
    })
  );

  router.get(
    "/requests",
    walletAuth,
    asyncHandler(async (req, res) => {
      const filter = queryAddress(
        req.query.address,
        "wallet address",
        { required: true }
      );

      ensureSelf(filter, req.wallet, "wallet address");

      await consumeRequest(req);

      res.json(
        await store.listRequests({
          address: req.wallet,
        })
      );
    })
  );

  router.post(
    "/users",
    walletAuth,
    validateBody("user"),
    asyncHandler(async (req, res) => {
      const {
        address: claimed,
        name,
        email,
        role,
      } = req.body;

      ensureSelf(
        claimed,
        req.wallet,
        "profile address"
      );

      await requireProof("user", req);

      await consumeRequest(req);

      res.status(200).json(
        await store.upsertUser({
          address: req.wallet,
          name,
          email,
          role,
          txHash: req.body.txHash,
        })
      );
    })
  );

  router.post(
    "/projects",
    walletAuth,
    validateBody("project"),
    asyncHandler(async (req, res) => {
      const { owner, ...data } = req.body;

      ensureSelf(
        owner,
        req.wallet,
        "project owner"
      );

      const proof = await requireProof(
        "project",
        req
      );

      await consumeRequest(req);

      const result = await store.createProject({
        ...data,
        owner: req.wallet,
        chainProjectId: proof.chainProjectId,
      });

      res
        .status(result.created ? 201 : 200)
        .json(result.project);
    })
  );

  router.post(
    "/investments",
    walletAuth,
    validateBody("investment"),
    asyncHandler(async (req, res) => {
      const { investor, ...data } = req.body;

      ensureSelf(
        investor,
        req.wallet,
        "investor address"
      );

      const proof = await requireProof(
        "investment",
        req
      );

      // Use the project ID returned by the verifier when available.
      const verifiedProjectId = proof.projectId
        ? Number(proof.projectId)
        : Number(data.projectId);

      if (
        !Number.isSafeInteger(verifiedProjectId) ||
        verifiedProjectId <= 0
      ) {
        throw badRequest(
          "Invalid verified project ID."
        );
      }

      if (
        proof.investor &&
        proof.investor.toLowerCase() !==
          req.wallet.toLowerCase()
      ) {
        throw forbidden(
          "The verified investor does not match the connected wallet."
        );
      }

      if (
        proof.projectId &&
        String(proof.projectId) !==
          String(data.projectId)
      ) {
        throw badRequest(
          "The verified project ID does not match the request."
        );
      }

      if (
        !(await store.getProject(verifiedProjectId))
      ) {
        throw notFound("Project not found.");
      }

      await consumeRequest(req);

      const result = await store.createInvestment({
        ...data,
        projectId: verifiedProjectId,
        investor: req.wallet,

        // Exact on-chain amount. Undefined only when chain
        // verification is disabled for development.
        amountWei: proof.amountWei,
      });

      res
        .status(result.created ? 201 : 200)
        .json(result.investment);
    })
  );

  router.post(
    "/projects/:id/milestones",
    walletAuth,
    validateParams("projectParams"),
    validateBody("milestone"),
    asyncHandler(async (req, res) => {
      ensureOwner(
        await store.getProject(req.params.id),
        req.wallet
      );

      await consumeRequest(req);

      res.status(201).json(
        await store.addMilestone(
          req.params.id,
          req.body.title
        )
      );
    })
  );

  router.post(
    "/projects/:id/milestones/:milestoneId/toggle",
    walletAuth,
    validateParams("milestoneParams"),
    asyncHandler(async (req, res) => {
      ensureOwner(
        await store.getProject(req.params.id),
        req.wallet
      );

      await consumeRequest(req);

      res.json(
        await store.toggleMilestone(
          req.params.id,
          req.params.milestoneId
        )
      );
    })
  );

  router.post(
    "/messages",
    walletAuth,
    validateBody("message"),
    asyncHandler(async (req, res) => {
      await consumeRequest(req);

      res.status(201).json(
        await store.createMessage({
          from: req.wallet,
          to: req.body.to,
          text: req.body.text,
        })
      );
    })
  );

  router.post(
    "/requests",
    walletAuth,
    validateBody("request"),
    asyncHandler(async (req, res) => {
      await consumeRequest(req);

      res.status(201).json(
        await store.createRequest({
          from: req.wallet,
          to: req.body.to,
        })
      );
    })
  );

  return router;
};

module.exports = { createRouter };
