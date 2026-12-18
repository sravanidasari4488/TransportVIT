const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const User = require("../models/User");
const config = require("../config");
const {
  ROLES,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  MIN_PASSWORD_LENGTH,
  BCRYPT_ROUNDS,
} = require("../constants");

// NOTE: in-memory store; resets on restart and is per-instance. Move to
// Redis or a Mongo TTL collection if the API is ever scaled horizontally.
const otpStore = new Map();

const signToken = (payload) =>
  jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

const buildDefaultPasswordCandidates = (name = "") => {
  const raw = String(name || "").trim();
  const compact = raw.replace(/\s+/g, "");
  const firstToken = raw.split(/\s+/).filter(Boolean)[0] || "";
  const candidates = [
    `${raw}@123`,
    `${compact}@123`,
    `${firstToken}@123`,
    `${compact.toLowerCase()}@123`,
    `${firstToken.toLowerCase()}@123`,
  ].filter((v) => v && v !== "@123");
  return Array.from(new Set(candidates));
};

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
});

const normalizeBusRoute = (route) => {
  const normalized = String(route || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  return normalized || null;
};

const sanitizeUser = (userDoc) => ({
  id: userDoc._id,
  regNo: userDoc.regNo,
  name: userDoc.name || userDoc.displayName,
  email: userDoc.email,
  role: userDoc.role,
  busRoute: normalizeBusRoute(userDoc.busRoute || userDoc.selectedRoute),
  dues: userDoc.dues || 0,
  paidStatus: userDoc.paidStatus || "Unpaid",
  isFirstLogin: !!userDoc.isFirstLogin,
});

/**
 * Creates the admin account on first run, only when ADMIN_PASSWORD is set in
 * the environment. There is no built-in default password.
 */
async function ensureAdminFromEnv() {
  const { email, password } = config.admin;
  if (!password) return null;
  let admin = await User.findOne({ role: ROLES.ADMIN, email });
  if (!admin) {
    admin = await User.create({
      regNo: "ADMIN",
      name: "Transport Admin",
      displayName: "Transport Admin",
      email,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: ROLES.ADMIN,
      isFirstLogin: false,
      paidStatus: "Paid",
      dues: 0,
    });
  }
  return admin;
}
exports.ensureAdminFromEnv = ensureAdminFromEnv;

exports.login = async (req, res) => {
  try {
    const role = (req.body.role || ROLES.STUDENT).toString().toLowerCase();
    const username = (req.body.username || req.body.regNo || "").toString().trim();
    const password = (req.body.password || "").toString();

    if (!username || !password) {
      return res.status(400).json({ success: false, error: "username and password are required" });
    }

    let user;

    if (role === ROLES.ADMIN) {
      user = await User.findOne({ role: ROLES.ADMIN, email: username.toLowerCase() });
      if (!user || !user.password) {
        return res.status(401).json({ success: false, error: "Invalid admin credentials" });
      }
    } else {
      const regNo = username.toUpperCase();
      user = await User.findOne({ regNo, role: ROLES.STUDENT });
      if (!user || !user.password) {
        return res.status(401).json({ success: false, error: "Invalid student credentials" });
      }
    }

    let ok = await bcrypt.compare(password, user.password);

    // Migration-safe fallback for first login when old uploads used
    // slightly different "name@123" formatting.
    if (!ok && user.role === ROLES.STUDENT && user.isFirstLogin) {
      const defaultCandidates = buildDefaultPasswordCandidates(user.name || user.displayName || "");
      if (defaultCandidates.includes(password)) {
        ok = true;
        user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
      }
    }

    if (!ok) {
      return res.status(401).json({ success: false, error: "Invalid credentials" });
    }

    user.lastLogin = new Date();
    await user.save();

    const freshUser = await User.findById(user._id);
    const busRoute = normalizeBusRoute(
      freshUser?.busRoute || freshUser?.selectedRoute || user.busRoute || user.selectedRoute
    );

    const token = signToken({
      id: user._id.toString(),
      regNo: user.regNo,
      role: user.role,
      busRoute,
    });
    return res.json({
      success: true,
      token,
      role: user.role,
      busRoute,
      name: user.name || user.displayName,
      regNo: user.regNo,
      user: sanitizeUser(freshUser || user),
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const regNo = (req.body.regNo || "").toString().trim().toUpperCase();
    const oldPassword = (req.body.oldPassword || "").toString();
    const newPassword = (req.body.newPassword || "").toString();

    if (!regNo || !oldPassword || !newPassword) {
      return res.status(400).json({ success: false, error: "regNo, oldPassword and newPassword are required" });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const user = await User.findOne({ regNo });
    if (!user || !user.password) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const ok = await bcrypt.compare(oldPassword, user.password);
    if (!ok) {
      return res.status(401).json({ success: false, error: "Old password is incorrect" });
    }

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.isFirstLogin = false;
    await user.save();

    return res.json({ success: true, message: "Password changed successfully" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

exports.requestOtp = async (req, res) => {
  try {
    const regNo = (req.body.regNo || "").toString().trim().toUpperCase();
    if (!regNo) return res.status(400).json({ success: false, error: "regNo is required" });

    const user = await User.findOne({ regNo, role: ROLES.STUDENT });
    if (!user) return res.status(404).json({ success: false, error: "Student not found" });

    const otp = String(crypto.randomInt(100000, 1000000));
    otpStore.set(regNo, { otp, attempts: 0, expiresAt: Date.now() + OTP_TTL_MS });

    if (config.smtp.user) {
      await transporter.sendMail({
        from: config.smtp.from,
        to: user.email,
        subject: "Transport App Password Reset OTP",
        text: `Your OTP is ${otp}. It will expire in 10 minutes.`,
      });
    } else if (!config.isProduction) {
      console.log(`[dev] OTP for ${regNo}: ${otp}`);
    } else {
      otpStore.delete(regNo);
      return res.status(503).json({ success: false, error: "Email delivery is not configured" });
    }

    return res.json({ success: true, message: "OTP sent to registered email" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

exports.verifyOtpAndResetPassword = async (req, res) => {
  try {
    const regNo = (req.body.regNo || "").toString().trim().toUpperCase();
    const otp = (req.body.otp || "").toString().trim();
    const newPassword = (req.body.newPassword || "").toString();

    if (!regNo || !otp || !newPassword) {
      return res.status(400).json({ success: false, error: "regNo, otp, newPassword are required" });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const record = otpStore.get(regNo);
    if (!record || record.expiresAt < Date.now()) {
      otpStore.delete(regNo);
      return res.status(400).json({ success: false, error: "OTP expired or not found" });
    }
    record.attempts += 1;
    if (record.attempts > OTP_MAX_ATTEMPTS) {
      otpStore.delete(regNo);
      return res.status(429).json({ success: false, error: "Too many attempts. Request a new OTP." });
    }
    if (record.otp !== otp) {
      return res.status(400).json({ success: false, error: "Invalid OTP" });
    }

    const user = await User.findOne({ regNo, role: ROLES.STUDENT });
    if (!user) return res.status(404).json({ success: false, error: "Student not found" });

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.isFirstLogin = false;
    await user.save();
    otpStore.delete(regNo);

    return res.json({ success: true, message: "Password reset successful" });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

exports.me = async (req, res) => {
  try {
    const user = await User.findById(req.auth.id);
    if (!user) return res.status(404).json({ success: false, error: "User not found" });
    return res.json({ success: true, user: sanitizeUser(user) });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Could not load user" });
  }
};

exports.getStudentRoute = async (req, res) => {
  try {
    const user = await User.findById(req.auth.id);
    if (!user) return res.status(401).json({ success: false, error: "Invalid token" });
    if (user.role !== ROLES.STUDENT) {
      return res.status(403).json({ success: false, error: "Only students can access this endpoint" });
    }
    if (!user.busRoute) {
      return res.status(404).json({ success: false, error: "No route assigned for this student" });
    }
    return res.json({ success: true, route: { routeName: user.busRoute } });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Could not load route" });
  }
};
