"use strict";

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new HttpError(400, "BAD_REQUEST", message, details);
const unauthorized = (message) => new HttpError(401, "UNAUTHORIZED", message);
const forbidden = (message) => new HttpError(403, "FORBIDDEN", message);
const notFound = (message) => new HttpError(404, "NOT_FOUND", message);
const conflict = (message) => new HttpError(409, "CONFLICT", message);
const unavailable = (message) => new HttpError(503, "SERVICE_UNAVAILABLE", message);

const notFoundHandler = (req, res, next) => {
  next(notFound(`Unknown endpoint: ${req.method} ${req.originalUrl}`));
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "The server could not complete this request.";
  let details;

  if (err instanceof HttpError) {
    ({ status, code, details } = err);
    message = err.message;
  } else if (err?.type === "entity.parse.failed") {
    status = 400;
    code = "INVALID_JSON";
    message = "The request body is not valid JSON.";
  } else if (err?.type === "entity.too.large") {
    status = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = "The request body is too large.";
  } else if (err?.code === "23505" || err?.code === "SQLITE_CONSTRAINT_UNIQUE") {
    status = 409;
    code = "CONFLICT";
    message = "A record with this identifier already exists.";
  }

  if (status >= 500 && status !== 503) {
    // Do not log raw pg errors: they can contain connection details.
    console.error("[scholarfi-api] internal error", { code: err?.code || "INTERNAL" });
  }

  const body = { error: { code, message } };
  if (details !== undefined) body.error.details = details;
  return res.status(status).json(body);
};

const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

module.exports = {
  HttpError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  unavailable,
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
