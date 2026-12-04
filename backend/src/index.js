import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import cron from "node-cron";
import { config } from "./config.js";
import { errorHandler, sendError, sendSuccess } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.js";
import eventRoutes from "./routes/events.js";
import organizerRoutes from "./routes/organizer.js";
import superAdminRoutes from "./routes/superadmin.js";
import userRoutes from "./routes/users.js";
import webhookRoutes from "./routes/webhooks.js";
import { supabase } from "./services/supabase.js";

const app = express();

// Trust reverse proxy headers (Vercel, Render, Cloudflare)
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

const allowedOrigins = [
  ...config.frontendUrl.split(",").map((u) => u.trim()).filter(Boolean),
  ...(config.nodeEnv !== "production"
    ? ["http://localhost:5173", "http://127.0.0.1:5173"]
    : []),
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (config.nodeEnv !== "production") {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);

// Preserve rawBody for Razorpay HMAC SHA256 webhook verification
app.use(
  express.json({
    limit: "5mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many authentication requests. Please try again shortly.",
      details: null,
    },
  },
});

app.get("/health", (_req, res) => {
  return sendSuccess(res, {
    status: "ok",
    service: "selfound-backend",
    timestamp: new Date().toISOString(),
  });
});

app.use("/auth", authRateLimiter, authRoutes);
app.use("/events", eventRoutes);
app.use("/organizer", organizerRoutes);
app.use("/super-admin", superAdminRoutes);
app.use("/users", userRoutes);
app.use("/webhooks", webhookRoutes);

app.use((_req, res) => {
  return sendError(res, 404, "NOT_FOUND", "The requested API endpoint does not exist.");
});

app.use(errorHandler);

/**
 * Hourly cron job marking elapsed active events as 'expired'.
 */
export function startExpirationCron() {
  cron.schedule("0 * * * *", async () => {
    try {
      const { data, error } = await supabase.rpc("expire_elapsed_events");
      if (error) {
        console.error("[ExpiryCron Error]", error.message);
      } else if (data > 0) {
        console.log(`[ExpiryCron] Marked ${data} expired event(s).`);
      }
    } catch (err) {
      console.error("[ExpiryCron Exception]", err.message);
    }
  });
}

app.listen(config.port, () => {
  console.log(`Selfound backend listening on port ${config.port} (${config.nodeEnv})`);
  startExpirationCron();
});

export default app;
