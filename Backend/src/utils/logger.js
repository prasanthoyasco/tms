import winston from "winston";
import env from "../config/env.js";

const SENSITIVE_KEYS = new Set([
  "password",
  "oldpassword",
  "newpassword",
  "token",
  "refreshtoken",
  "refresh_token",
  "authorization",
  "otp",
  "otp_hash",
  "secret",
]);

function redactObject(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactObject(item, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactObject(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

const redactFormat = winston.format((info) => {
  // Mutate string keys in place so Winston's internal Symbol keys (e.g. Symbol(level), Symbol(message)) are preserved
  for (const key of Object.keys(info)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      info[key] = "[REDACTED]";
    } else if (info[key] !== null && typeof info[key] === "object") {
      info[key] = redactObject(info[key], 1);
    }
  }
  return info;
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (env.isProduction ? "info" : "debug"),
  defaultMeta: { service: "tms-backend", env: env.NODE_ENV },
  format: env.isProduction
    ? winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        redactFormat(),
        winston.format.json()
      )
    : winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
        redactFormat(),
        winston.format.printf(({ timestamp, level, message, requestId, ...meta }) => {
          const reqPart = requestId ? ` [${requestId}]` : "";
          const metaKeys = Object.keys(meta).filter(
            (k) => k !== "service" && k !== "env"
          );
          const metaStr = metaKeys.length
            ? ` ${JSON.stringify(
                Object.fromEntries(metaKeys.map((k) => [k, meta[k]]))
              )}`
            : "";
          return `${timestamp} ${level}${reqPart}: ${message}${metaStr}`;
        })
      ),
  transports: [new winston.transports.Console()],
});

export default logger;
