import crypto from "crypto";
import jwt from "jsonwebtoken";
import env from "../config/env.js";

export const generateToken = (payload) => {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
  });
};

export const generateRefreshToken = (payload) => {
  return jwt.sign(payload, env.REFRESH_SECRET, {
    expiresIn: env.REFRESH_TOKEN_EXPIRES_IN,
  });
};

export const decodeToken = (token) => {
  try {
    return jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    throw new Error("Invalid or expired token");
  }
};

export const decodeRefreshToken = (token) => {
  try {
    return jwt.verify(token, env.REFRESH_SECRET);
  } catch (err) {
    throw new Error("Invalid or expired refresh token");
  }
};

export const hashToken = (token) => {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
};

export const safeTokenCompare = (hashA, hashB) => {
  if (!hashA || !hashB) return false;
  const bufA = Buffer.from(hashA, "utf8");
  const bufB = Buffer.from(hashB, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};
