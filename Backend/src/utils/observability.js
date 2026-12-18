import * as Sentry from "@sentry/node";
import client from "prom-client";
import env from "../config/env.js";
import eventBus from "../tms/events/eventBus.service.js";

let sentryInitialized = false;

export function initSentry() {
  if (sentryInitialized || !env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: env.isProduction ? 0.1 : 1.0,
  });
  sentryInitialized = true;
}

export function captureException(err, context = {}) {
  if (!sentryInitialized) return;
  Sentry.withScope((scope) => {
    for (const [k, v] of Object.entries(context)) {
      scope.setExtra(k, v);
    }
    Sentry.captureException(err);
  });
}

// Prometheus metrics registry
export const metricsRegistry = new client.Registry();
if (process.env.NODE_ENV !== "test") {
  client.collectDefaultMetrics({ register: metricsRegistry });
}

const httpRequestCounter = new client.Counter({
  name: "tms_http_requests_total",
  help: "Total HTTP requests processed",
  labelNames: ["method", "route", "status_code"],
  registers: [metricsRegistry],
});

const httpRequestDuration = new client.Histogram({
  name: "tms_http_request_duration_seconds",
  help: "HTTP request latency in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

new client.Gauge({
  name: "tms_sse_active_connections",
  help: "Active SSE client connections",
  collect() {
    this.set(eventBus.getConnectionCount());
  },
  registers: [metricsRegistry],
});

export function metricsMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
    const route = req.route?.path || req.path || "unknown";
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };
    httpRequestCounter.inc(labels);
    httpRequestDuration.observe(labels, durationSec);
  });
  next();
}

export async function metricsHandler(req, res) {
  if (env.METRICS_TOKEN) {
    const auth = req.headers["authorization"] || "";
    if (auth !== `Bearer ${env.METRICS_TOKEN}`) {
      return res.status(401).send("Unauthorized");
    }
  }
  res.setHeader("Content-Type", metricsRegistry.contentType);
  return res.status(200).send(await metricsRegistry.metrics());
}
