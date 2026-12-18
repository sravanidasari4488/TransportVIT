const config = require("../config");

/** Wraps an async route handler so rejected promises reach the error handler. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  // Never leak internals on 5xx in production.
  const message = status >= 500 && config.isProduction ? "Internal server error" : err.message;
  res.status(status).json({ success: false, error: message });
};

const notFound = (req, res) =>
  res.status(404).json({ success: false, error: `Route not found: ${req.method} ${req.originalUrl}` });

module.exports = { asyncHandler, HttpError, errorHandler, notFound };
