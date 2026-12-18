import express from "express";
import cors from "cors";
import helmet from "helmet";
import env from "./config/env.js";
import { sequelize } from "./db/index.js";
import logger from "./utils/logger.js";
import requestLogger from "./middleware/requestLogger.js";
import responseHelper from "./middleware/responseHelper.js";
import { apiRateLimiter } from "./middleware/rateLimiters.js";
import userRoutes from "./user/routes/index.js";
import tmsRoutes from "./tms/index.js";
import {
  initSentry,
  captureException,
  metricsMiddleware,
  metricsHandler,
} from "./utils/observability.js";

initSentry();

const app = express();

app.set("trust proxy", 1);

app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));

// CORS allowlist
const allowedOrigins = new Set(env.CORS_ORIGINS);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Disposition"],
    credentials: true,
  })
);

app.use(requestLogger);
app.use(metricsMiddleware);
app.use(helmet());

// Response helper
app.use(responseHelper);

// Liveness & readiness probes
app.get("/", (req, res) => {
  res.status(200).send("OK");
});

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", async (req, res) => {
  try {
    await sequelize.authenticate();
    return res.status(200).json({ status: "ready" });
  } catch (err) {
    return res.status(503).json({
      status: "not_ready",
      message: env.isProduction ? "Database unavailable" : err.message,
    });
  }
});

app.get("/metrics", metricsHandler);

// API routes with general rate limiting
app.use("/api/v1", apiRateLimiter);
app.use("/api/v1", userRoutes);
app.use("/api/v1", tmsRoutes);

// 404
app.use((req, res) => {
  res.sendError("Route not found", 404);
});

// Global error handler
app.use((err, req, res, next) => {
  if (err?.message === "Not allowed by CORS") {
    return res.sendError("CORS origin not allowed", 403);
  }
  if (err?.name === "ZodError") {
    return res.sendError("Validation Error", 422, err.errors);
  }
  if (err?.name === "MulterError") {
    return res.sendError(err.message || "File upload error", 400);
  }

  const statusCode = err?.statusCode || err?.status || 500;
  const message =
    env.isProduction && statusCode >= 500
      ? "Internal Server Error"
      : err?.message || "Internal Server Error";

  if (statusCode >= 500) {
    captureException(err, { requestId: req.id, path: req.originalUrl, method: req.method });
    logger.error("Unhandled error", {
      requestId: req.id,
      message: err?.message,
      stack: err?.stack,
    });
  }

  return res.sendError(message, statusCode, err?.errors || null);
});

export default app;
