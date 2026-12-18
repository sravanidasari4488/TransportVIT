const express = require("express");
const cors = require("cors");
const http = require("http");
const mongoose = require("mongoose");

const config = require("./config");
const routes = require("./routes");
const { initSocket } = require("./realtime/socket");
const { ensureAdminFromEnv } = require("./controllers/authController");
const { errorHandler, notFound } = require("./middleware/errorHandler");

const app = express();
const server = http.createServer(app);
initSocket(server, config.corsOrigins);

// An empty allow-list means "same-origin / native apps only" (native clients send no Origin header).
app.use(
  cors({
    origin: config.corsOrigins.length ? config.corsOrigins : false,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-device-key"],
  })
);
app.use(express.json());

app.get("/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

async function start() {
  await mongoose.connect(config.mongoUri);
  console.log("MongoDB connected");
  await ensureAdminFromEnv();
  server.listen(config.port, "0.0.0.0", () => console.log(`API listening on :${config.port}`));
}

if (require.main === module) {
  start().catch((err) => {
    console.error("Failed to start:", err.message);
    process.exit(1);
  });
}

module.exports = { app, server, start };
