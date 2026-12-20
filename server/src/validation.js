"use strict";

const { utils } = require("ethers");
const { z } = require("zod");
const { badRequest } = require("./errors");

const address = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{40}$/, "Enter a valid wallet address.")
  .transform((value) => utils.getAddress(value.toLowerCase()).toLowerCase());

const txHash = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{64}$/, "Enter a valid transaction hash.")
  .optional();

const positiveAmount = z.number().finite().positive().max(1_000_000_000);

const urlOrEmpty = z
  .string()
  .trim()
  .max(300)
  .refine((value) => !value || /^https?:\/\//i.test(value), "Enter a valid http(s) URL.");

const schemas = {
  user: z.object({
    address,
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(200),
    role: z.enum(["scholar", "investor"]),
  }),
  project: z.object({
    owner: address,
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(4000),
    githubLink: urlOrEmpty.default(""),
    category: z.string().trim().min(1).max(60).default("Research"),
    goal: positiveAmount,
    txHash,
  }),
  investment: z.object({
    projectId: z.number().int().positive(),
    investor: address,
    amount: positiveAmount,
    txHash,
  }),
  milestone: z.object({
    title: z.string().trim().min(1).max(120),
  }),
  message: z.object({
    to: address,
    text: z.string().trim().min(1).max(2000),
  }),
  request: z.object({
    to: address,
  }),
  projectParams: z.object({
    id: z.coerce.number().int().positive(),
  }),
  milestoneParams: z.object({
    id: z.coerce.number().int().positive(),
    milestoneId: z.coerce.number().int().positive(),
  }),
};

const validateBody = (key) => (req, res, next) => {
  const parsed = schemas[key].safeParse(req.body);
  if (!parsed.success) return next(badRequest("Invalid request body.", parsed.error.flatten()));
  req.body = parsed.data;
  return next();
};

const validateParams = (key) => (req, res, next) => {
  const parsed = schemas[key].safeParse(req.params);
  if (!parsed.success) return next(badRequest("Invalid URL parameter.", parsed.error.flatten()));
  req.params = parsed.data;
  return next();
};

module.exports = { schemas, validateBody, validateParams, address };
