require("dotenv").config();

const isProduction = process.env.NODE_ENV === "production";

const required = (name) => {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env and fill it in.`
    );
  }
  return value.trim();
};

const list = (value) =>
  String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const config = Object.freeze({
  isProduction,
  port: Number(process.env.PORT) || 4000,
  mongoUri: required("MONGO_URI"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  gpsDeviceKey: required("GPS_DEVICE_KEY"),
  corsOrigins: list(process.env.CORS_ORIGINS),
  admin: Object.freeze({
    email: (process.env.ADMIN_EMAIL || "admin@vitap").trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || "",
  }),
  smtp: Object.freeze({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
  }),
  rateLimit: Object.freeze({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  }),
});

module.exports = config;
