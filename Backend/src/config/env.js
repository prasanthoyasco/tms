import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Backend/.env explicitly regardless of cwd
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";

function requireEnv(name, fallbackNames = []) {
  const candidates = [name, ...fallbackNames];
  for (const key of candidates) {
    const val = process.env[key];
    if (val && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  throw new Error(
    `Missing required environment variable: ${candidates.join(" or ")}`
  );
}

function optionalEnv(name, defaultValue = undefined) {
  const val = process.env[name];
  if (val && String(val).trim() !== "") return String(val).trim();
  return defaultValue;
}

function parseOrigins(raw) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

const corsOrigins = parseOrigins(process.env.CORS_ORIGINS);
const clientUrl = optionalEnv("CLIENT_URL", "http://localhost:3000");
if (corsOrigins.length === 0 && clientUrl) {
  corsOrigins.push(clientUrl);
}

export const env = {
  NODE_ENV,
  isProduction,
  PORT: parseInt(optionalEnv("PORT", "4000"), 10),
  HOST: optionalEnv("HOST", "0.0.0.0"),

  DATABASE_URL: requireEnv("DATABASE_URL"),

  JWT_SECRET: requireEnv("JWT_SECRET"),
  REFRESH_SECRET: requireEnv("JWT_REFRESH_SECRET", ["REFRESH_SECRET"]),
  ACCESS_TOKEN_EXPIRES_IN: optionalEnv("ACCESS_TOKEN_EXPIRES_IN", "15m"),
  REFRESH_TOKEN_EXPIRES_IN: optionalEnv("REFRESH_TOKEN_EXPIRES_IN", "7d"),

  CORS_ORIGINS: corsOrigins,
  CLIENT_URL: clientUrl,
  APP_NAME: optionalEnv("APP_NAME", "Task Management System"),

  SMTP_HOST: optionalEnv("SMTP_HOST"),
  SMTP_PORT: parseInt(optionalEnv("SMTP_PORT", "587"), 10),
  SMTP_SECURE: optionalEnv("SMTP_SECURE", "false") === "true",
  SMTP_USER: optionalEnv("SMTP_USER"),
  SMTP_PASS: optionalEnv("SMTP_PASS"),
  VERIFIED_SENDER: optionalEnv(
    "VERIFIED_SENDER",
    optionalEnv("SMTP_FROM", "task.ateliermanagement@gmail.com")
  ),
  SUPER_ADMIN_EMAILS: parseOrigins(process.env.SUPER_ADMIN_EMAILS),

  DO_SPACES_KEY: optionalEnv("DO_SPACES_KEY"),
  DO_SPACES_SECRET: optionalEnv("DO_SPACES_SECRET"),
  DO_SPACES_BUCKET: optionalEnv("DO_SPACES_BUCKET"),
  DO_SPACES_REGION: optionalEnv("DO_SPACES_REGION"),
  DO_SPACES_ENDPOINT: optionalEnv("DO_SPACES_ENDPOINT"),
  DO_SPACES_CDN: optionalEnv("DO_SPACES_CDN"),

  VAPID_PUBLIC_KEY: isProduction
    ? requireEnv("VAPID_PUBLIC_KEY")
    : optionalEnv("VAPID_PUBLIC_KEY"),
  VAPID_PRIVATE_KEY: isProduction
    ? requireEnv("VAPID_PRIVATE_KEY")
    : optionalEnv("VAPID_PRIVATE_KEY"),
  VAPID_SUBJECT: optionalEnv("VAPID_SUBJECT", "mailto:admin@taskmanagement.com"),

  // Phase 8.3 Distributed scale & observability (optional)
  REDIS_URL: optionalEnv("REDIS_URL"),
  SENTRY_DSN: optionalEnv("SENTRY_DSN"),
  METRICS_TOKEN: optionalEnv("METRICS_TOKEN"),
  DEFAULT_TIMEZONE: optionalEnv("DEFAULT_TIMEZONE", "Asia/Kolkata"),
};

export function validateProductionEnv() {
  if (!isProduction) return;
  const requiredInProd = [
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASS",
    "DO_SPACES_KEY",
    "DO_SPACES_SECRET",
    "DO_SPACES_BUCKET",
    "DO_SPACES_REGION",
    "DO_SPACES_ENDPOINT",
  ];
  const missing = requiredInProd.filter((k) => !env[k]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(", ")}`
    );
  }
  if (env.CORS_ORIGINS.includes("*")) {
    throw new Error("CORS_ORIGINS must not contain '*' in production");
  }
}

export default env;
