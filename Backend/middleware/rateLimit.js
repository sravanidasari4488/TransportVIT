const rateLimit = require("express-rate-limit");
const config = require("../config");

// Applied to login / OTP / password endpoints to slow down brute force.
const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many attempts. Please try again later." },
});

module.exports = { authLimiter };
