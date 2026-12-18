import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { getRedisClient } from "../config/redis.js";

function buildStore(prefix) {
  const redis = getRedisClient();
  if (!redis) return undefined;
  return new RedisStore({
    prefix: `tms:rl:${prefix}:`,
    sendCommand: (...args) => redis.call(...args),
  });
}

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: buildStore("login"),
  message: {
    status: "error",
    message: "Too many login attempts. Please try again after 15 minutes.",
  },
});

export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: buildStore("otp"),
  message: {
    status: "error",
    message: "Too many password reset requests. Please try again later.",
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  store: buildStore("api"),
  message: {
    status: "error",
    message: "Too many requests. Please slow down.",
  },
});
