// Usage: ADMIN_PASSWORD='new-strong-password' npm run admin:set-password
// Creates the admin if missing, otherwise replaces its password hash.
// Run this once after deploying, to retire any previously hard-coded password.
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { ROLES, BCRYPT_ROUNDS, MIN_PASSWORD_LENGTH } = require("../constants");

(async () => {
  const email = (process.env.ADMIN_EMAIL || "admin@vitap").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  await mongoose.connect(process.env.MONGO_URI);
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const result = await User.findOneAndUpdate(
    { role: ROLES.ADMIN, email },
    {
      $set: { password: hash, isFirstLogin: false },
      $setOnInsert: { regNo: "ADMIN", name: "Transport Admin", displayName: "Transport Admin", paidStatus: "Paid", dues: 0 },
    },
    { upsert: true, new: true }
  );
  console.log(`Admin password set for ${result.email}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
