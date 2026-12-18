import crypto from "crypto";
import * as OTPAuth from "otpauth";
import env from "../config/env.js";

function deriveKey() {
  const raw = process.env.TOTP_ENCRYPTION_KEY || env.JWT_SECRET;
  return crypto.createHash("sha256").update(String(raw)).digest();
}

export function encryptSecret(plainText) {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptSecret(encryptedPayload) {
  if (!encryptedPayload) return null;
  const parts = String(encryptedPayload).split(".");
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function generateTotpEnrollment(email) {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: env.APP_NAME || "Task Management System",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });

  return {
    secret: secret.base32,
    otpauthUrl: totp.toString(),
  };
}

export function verifyTotpCode(base32Secret, code) {
  if (!base32Secret || !code) return false;
  const cleanCode = String(code).replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const totp = new OTPAuth.TOTP({
    issuer: env.APP_NAME || "Task Management System",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(base32Secret),
  });

  const delta = totp.validate({ token: cleanCode, window: 1 });
  return delta !== null;
}
