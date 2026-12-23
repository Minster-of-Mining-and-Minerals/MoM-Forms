const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const path = require("path");
const cron = require("node-cron");

dotenv.config();

// Process dates in UTC on the server regardless of host OS timezone
process.env.TZ = "UTC";

const { dateSerializationMiddleware } = require("./utils/dateSerializer");
const { auditRequests, removeOldEntries } = require("./services/auditService");
const { cleanUnattachedFiles } = require("./controllers/public-controllers/publicFormController");

const app = express();

// Behind nginx: req.ip is the visitor's address (used by the rate limit)
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));
app.disable("x-powered-by");

app.use(
  express.json({
    limit: "2mb",
    verify: (req, res, buf) => {
      if (!buf.length) return;
      try {
        JSON.parse(buf);
      } catch {
        const error = new Error("Invalid JSON payload");
        error.status = 400;
        error.expose = true;
        throw error;
      }
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Public folder: only profile pictures live here. Only pictures open in the browser.
const publicFileHeaders = (res, filePath) => {
  res.set("X-Content-Type-Options", "nosniff");
  if (/\.(png|jpe?g|webp)$/i.test(filePath)) res.set("Content-Disposition", "inline");
  else {
    res.set("Content-Type", "application/octet-stream");
    res.set("Content-Disposition", "attachment");
  }
};
app.use("/uploads", express.static(path.join(__dirname, "uploads"), { setHeaders: publicFileHeaders }));

// ================== CORS ==================
// FRONTEND_URL (comma-separated) in production; any origin in development
const allowed = String(process.env.FRONTEND_URL || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(
  cors({
    origin: allowed.length ? allowed : true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    credentials: true,
    optionsSuccessStatus: 204,
  }),
);

// Serialize all API date fields as ISO UTC strings
app.use(dateSerializationMiddleware);

// Audit log: every change request of every account (services/auditService.js)
app.use(auditRequests);

// ================== Database ==================
const { sequelize } = require("./models");

const connectWithRetry = async (retries = 10, delay = 5000) => {
  for (let i = 1; i <= retries; i++) {
    try {
      await sequelize.authenticate();
      console.log("Database connected");
      return;
    } catch (err) {
      console.error(`DB connection failed (attempt ${i}/${retries}):`, err.message);
      if (i === retries) process.exit(1);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
};

// ================== Routes ==================
// Accounts
app.use("/api/users", require("./routers/user-routes/userRoutes"));
app.use("/api/roles", require("./routers/user-routes/roleRoutes"));
app.use("/api/user-roles", require("./routers/user-routes/userRoleRoutes"));
app.use("/api/auth/forgot-password", require("./routers/user-routes/forgotPasswordRoutes"));
app.use("/api/auth", require("./routers/user-routes/authRoutes"));
app.use("/api/profile", require("./routers/user-routes/profileRoutes"));
app.use("/api/change-password", require("./routers/user-routes/passwordChangeRoutes"));
app.use("/api/permissions", require("./routers/user-routes/permissionRoutes"));
app.use("/api/notifications", require("./routers/user-routes/notificationRoutes"));
app.use("/api/attachments", require("./routers/attachment-routes/attachmentRoute"));
app.use("/api/audit-logs", require("./routers/audit-routes/auditRoutes"));

// Forms and responses
app.use("/api/forms", require("./routers/form-routes/formRoutes"));
app.use("/api/submissions", require("./routers/submission-routes/submissionRoutes"));
app.use("/api/public", require("./routers/public-routes/publicRoutes"));

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.get("/", (req, res) => res.json({ message: "Ministry of Mines Forms API" }));

// ================== Error Handler ==================
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") return res.status(413).json({ success: false, message: "The request is too large." });
  console.error("Error:", err.message);
  const status = err.status || 500;
  res.status(status).json({ success: false, message: status < 500 || err.expose ? err.message : "Internal Server Error" });
});

// ================== Start ==================
if (require.main === module) {
  connectWithRetry();
  const port = process.env.PORT || 4000;
  app.listen(port, () => console.log(`API running at http://localhost:${port}`));

  // Hourly: remove uploads never submitted (older than 6 h) and audit rows past retention
  cron.schedule("17 * * * *", async () => {
    try {
      const n = await cleanUnattachedFiles(6);
      if (n) console.log(`Removed ${n} unsubmitted upload(s).`);
    } catch (e) {
      console.error("Upload clean-up:", e.message);
    }
    removeOldEntries();
  });
}

module.exports = app;
