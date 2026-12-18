import nodemailer from "nodemailer";
import env from "../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST || "smtp-relay.brevo.com",
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth:
    env.SMTP_USER && env.SMTP_PASS
      ? {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        }
      : undefined,
  connectionTimeout: 30000,
});

if (
  process.env.NODE_ENV !== "test" &&
  env.SMTP_HOST &&
  env.SMTP_USER &&
  env.SMTP_PASS
) {
  transporter.verify((err) => {
    if (err) {
      console.error("SMTP Connection Failed:", err.message);
    } else {
      console.log("SMTP Ready");
    }
  });
}

export const VERIFIED_SENDER = env.VERIFIED_SENDER;
export default transporter;
