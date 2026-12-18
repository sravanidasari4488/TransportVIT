const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config");

const bearerToken = (req) => {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
};

/** Verifies the JWT and exposes its payload as req.auth ({ id, regNo, role, busRoute }). */
const authenticate = (req, res, next) => {
  const token = bearerToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: "Authentication required" });
  }
  try {
    req.auth = jwt.verify(token, config.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ success: false, error: "Invalid or expired token" });
  }
};

/** Use after authenticate. Allows only the listed roles. */
const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ success: false, error: "Insufficient permissions" });
    }
    return next();
  };

/** Use after authenticate. Allows admins, or the user whose regNo is in req.params[param]. */
const requireSelfOrAdmin =
  (param = "regNo") =>
  (req, res, next) => {
    const target = String(req.params[param] || "").toUpperCase();
    const isSelf = req.auth && String(req.auth.regNo || "").toUpperCase() === target;
    if (req.auth && (req.auth.role === "admin" || isSelf)) return next();
    return res.status(403).json({ success: false, error: "Insufficient permissions" });
  };

const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

/**
 * Authenticates the GPS tracker hardware with a shared secret.
 * Preferred: `x-device-key` header. Legacy fallback: `?key=` query param, for
 * GSM modules that cannot set HTTP headers.
 */
const requireDeviceKey = (req, res, next) => {
  const provided = req.get("x-device-key") || req.query.key;
  if (!provided || !safeEqual(provided, config.gpsDeviceKey)) {
    return res.status(401).json({ success: false, error: "Invalid device key" });
  }
  return next();
};

module.exports = { authenticate, requireRole, requireSelfOrAdmin, requireDeviceKey };
