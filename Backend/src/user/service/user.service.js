import crypto from "crypto";
import bcrypt from "bcrypt";
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import env from "../../config/env.js";
import User from "../models/user.model.js";
import UserSession from "../models/userSession.model.js";
import PasswordResetOtp from "../models/passwordResetOtp.model.js";
import UserPreference from "../models/userPreference.model.js";
import Employee from "../../tms/employee/models/employee.model.js";
import transporter, { VERIFIED_SENDER } from "../../utils/mailer.js";
import {
  generateToken,
  generateRefreshToken,
  decodeRefreshToken,
  hashToken,
  safeTokenCompare,
} from "../../utils/token.js";
import {
  encryptSecret,
  decryptSecret,
  generateTotpEnrollment,
  verifyTotpCode,
} from "../../utils/totp.js";
import activityLogService from "../../tms/activity/activityLog.service.js";

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_OTPS_PER_HOUR = 5;

function sanitizeUser(userRecord) {
  const plain =
    typeof userRecord?.get === "function"
      ? userRecord.get({ plain: true })
      : { ...userRecord };
  delete plain.password;
  delete plain.token;
  delete plain.totp_secret_encrypted;
  return plain;
}

const userService = {
  async createUser({ username, email, password, phone, role, created_by }) {
    const exists = await User.findOne({ where: { email } });
    if (exists) throw new Error("Email already exists");

    const hashed = await bcrypt.hash(password, 10);

    const transaction = await User.sequelize.transaction();
    try {
      const user = await User.create(
        {
          username,
          email,
          password: hashed,
          phone,
          role,
          created_by,
        },
        { transaction }
      );

      let employee = null;
      if (role && role.toLowerCase() === "employee") {
        employee = await Employee.create(
          {
            name: username,
            email,
            phone,
          },
          { transaction }
        );
      }

      await transaction.commit();
      return { user: sanitizeUser(user), employee };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async getUsers(options = {}) {
    const rawLimit = parseInt(options.limit, 10);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 200) : 100;
    const rawPage = parseInt(options.page, 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const offset = (page - 1) * limit;

    return await User.findAll({
      where: { is_active: true, deleted_by: null },
      attributes: { exclude: ["password", "token", "totp_secret_encrypted"] },
      limit,
      offset,
      order: [["createdAt", "DESC"]],
    });
  },

  async getUserById(id) {
    const user = await User.findByPk(id, {
      attributes: { exclude: ["password", "token", "totp_secret_encrypted"] },
    });
    if (!user) throw new Error("User not found");
    return user;
  },

  async getMe(id) {
    if (!id) throw new Error("User id is required");

    const user = await User.findByPk(id, {
      attributes: { exclude: ["password", "token", "totp_secret_encrypted"] },
      raw: true,
    });

    if (!user) {
      const err = new Error("User not found");
      err.status = 404;
      throw err;
    }

    let employee = null;
    if (user.email) {
      employee = await Employee.findOne({
        where: { email: user.email },
        attributes: ["id", "name", "email", "department", "position"],
        raw: true,
      });
    }

    return {
      ...user,
      employee_id: employee?.id || null,
      department: employee?.department || null,
      position: employee?.position || null,
      employee_profile: employee || null,
    };
  },

  async loginUser({ identifier, password, totpCode }, meta = {}) {
    const user = await User.findOne({
      where: {
        [Op.or]: [{ email: identifier }, { phone: identifier }],
      },
    });

    if (!user || !user.is_active || user.deleted_by) {
      throw new Error("Invalid credentials");
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw new Error("Invalid credentials");

    if (user.totp_enabled && user.totp_secret_encrypted) {
      if (!totpCode) {
        return {
          requiresTwoFactor: true,
          message: "Two-factor authentication code required",
        };
      }
      const decrypted = decryptSecret(user.totp_secret_encrypted);
      if (!decrypted || !verifyTotpCode(decrypted, totpCode)) {
        throw new Error("Invalid two-factor authentication code");
      }
    }

    let employee = null;
    if (user.role.toLowerCase() === "employee") {
      employee = await Employee.findOne({
        where: {
          [Op.or]: [{ email: user.email }, { phone: user.phone }],
        },
      });
    }

    const sessionId = uuidv4();
    const accessPayload = {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      employee_id: employee?.id || null,
      sid: sessionId,
    };

    const token = generateToken(accessPayload);
    const refreshToken = generateRefreshToken({
      id: user.id,
      sid: sessionId,
      type: "refresh",
    });

    await UserSession.create({
      id: sessionId,
      user_id: user.id,
      refresh_token_hash: hashToken(refreshToken),
      user_agent: meta.userAgent ? String(meta.userAgent).slice(0, 512) : null,
      ip_address: meta.ipAddress ? String(meta.ipAddress).slice(0, 64) : null,
      expires_at: new Date(Date.now() + REFRESH_TTL_MS),
    });

    return {
      message: `${user.role} ${user.username} Login successful`,
      token,
      refreshToken,
      user: {
        ...sanitizeUser(user),
        employee_id: employee?.id || null,
        department: employee?.department || null,
        position: employee?.position || null,
        employee_profile: employee || null,
      },
    };
  },

  async updateUserById(id, updateData, updated_by) {
    const user = await User.findByPk(id);
    if (!user) throw new Error("User not found");

    const before = {
      username: user.username,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    const { password: _p, token: _t, totp_secret_encrypted: _s, ...safeUpdateData } =
      updateData;

    await user.update({
      ...safeUpdateData,
      updated_by,
    });

    await activityLogService.record({
      entity_type: "user",
      entity_id: user.id,
      action: "updated",
      actor: { id: updated_by },
      changes: { before, after: safeUpdateData },
    });

    return sanitizeUser(user);
  },

  async softDeleteUser(id, deleted_by) {
    const user = await User.findByPk(id);
    if (!user) throw new Error("User not found");

    await user.update({
      is_active: false,
      deleted_by,
      token: null,
    });

    await UserSession.update(
      { revoked_at: new Date() },
      { where: { user_id: id, revoked_at: null } }
    );

    await activityLogService.record({
      entity_type: "user",
      entity_id: user.id,
      action: "deactivated",
      actor: { id: deleted_by },
      changes: { is_active: { before: true, after: false } },
    });

    return { message: "User deleted successfully" };
  },

  async restoreUser(id) {
    const user = await User.findByPk(id);
    if (!user) throw new Error("User not found");

    await user.update({
      is_active: true,
      deleted_by: null,
    });

    return { message: "User restored successfully" };
  },

  async refreshAccessToken(refreshToken, meta = {}) {
    if (!refreshToken) {
      throw new Error("Refresh token is required");
    }

    const decoded = decodeRefreshToken(refreshToken);
    if (!decoded?.id || !decoded?.sid || decoded.type !== "refresh") {
      throw new Error("Invalid refresh token");
    }

    const session = await UserSession.findOne({
      where: {
        id: decoded.sid,
        user_id: decoded.id,
      },
    });

    if (!session || session.revoked_at || session.expires_at <= new Date()) {
      throw new Error("Invalid or expired refresh token");
    }

    const incomingHash = hashToken(refreshToken);
    if (!safeTokenCompare(incomingHash, session.refresh_token_hash)) {
      // Possible token reuse: revoke the session immediately
      await session.update({ revoked_at: new Date() });
      throw new Error("Invalid refresh token");
    }

    const user = await User.findByPk(decoded.id);
    if (!user || !user.is_active || user.deleted_by) {
      await session.update({ revoked_at: new Date() });
      throw new Error("Account is inactive or no longer exists");
    }

    let employee = null;
    if (user.role.toLowerCase() === "employee") {
      employee = await Employee.findOne({
        where: {
          [Op.or]: [{ email: user.email }, { phone: user.phone }],
        },
        attributes: ["id"],
      });
    }

    const newToken = generateToken({
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      employee_id: employee?.id || null,
      sid: session.id,
    });

    const newRefreshToken = generateRefreshToken({
      id: user.id,
      sid: session.id,
      type: "refresh",
    });

    await session.update({
      refresh_token_hash: hashToken(newRefreshToken),
      expires_at: new Date(Date.now() + REFRESH_TTL_MS),
      user_agent: meta.userAgent
        ? String(meta.userAgent).slice(0, 512)
        : session.user_agent,
      ip_address: meta.ipAddress
        ? String(meta.ipAddress).slice(0, 64)
        : session.ip_address,
    });

    return { token: newToken, refreshToken: newRefreshToken };
  },

  async logoutUser(userId, sessionId = null) {
    const user = await User.findByPk(userId);
    if (!user) throw new Error("User not found");

    const where = sessionId
      ? { id: sessionId, user_id: userId, revoked_at: null }
      : { user_id: userId, revoked_at: null };

    await UserSession.update({ revoked_at: new Date() }, { where });
    await user.update({ token: null });

    return { message: "Logout successful" };
  },

  async changePassword(userId, oldPassword, newPassword) {
    const user = await User.findByPk(userId);
    if (!user) throw new Error("User not found");

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) throw new Error("Old password is incorrect");

    const hashed = await bcrypt.hash(newPassword, 10);
    await user.update({ password: hashed, token: null });

    await UserSession.update(
      { revoked_at: new Date() },
      { where: { user_id: user.id, revoked_at: null } }
    );

    return { message: "Password changed successfully" };
  },

  async sendPasswordResetOtp(email) {
    if (!email) throw new Error("Email is required");

    // Clean up expired records opportunistically
    await PasswordResetOtp.destroy({
      where: {
        expires_at: { [Op.lt]: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });

    const user = await User.findOne({
      where: { email, is_active: true, deleted_by: null },
    });

    // Return uniform response to avoid email enumeration
    if (!user) {
      return {
        message: "If an account with that email exists, an OTP has been sent",
      };
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCount = await PasswordResetOtp.count({
      where: {
        email,
        createdAt: { [Op.gte]: oneHourAgo },
      },
    });

    if (recentCount >= MAX_OTPS_PER_HOUR) {
      throw new Error("Too many OTP requests. Please try again later.");
    }

    const otpPlain = crypto.randomInt(100000, 1000000).toString();
    const otp_token = uuidv4();
    const otp_hash = await bcrypt.hash(otpPlain, 10);
    const expires_at = new Date(Date.now() + OTP_TTL_MS);

    const record = await PasswordResetOtp.create({
      email,
      otp_token,
      otp_hash,
      expires_at,
    });

    const html = `
      <div style="font-family: Arial, sans-serif; color:#111; line-height:1.4">
        <h3>Password reset</h3>
        <p>Hi ${user.username || user.email},</p>
        <p>Your password reset code is:</p>
        <div style="display:inline-block;padding:10px 14px;background:#f3f4f6;border-radius:6px;font-weight:700;font-size:1.1rem;">
          ${otpPlain}
        </div>
        <p>This code will expire in 15 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
        <p><a href="${env.CLIENT_URL}" target="_blank" rel="noreferrer">Open app</a></p>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: `"Support" <${VERIFIED_SENDER}>`,
        to: user.email,
        subject: "Your password reset code",
        html,
      });
    } catch (mailErr) {
      await record.destroy();
      console.error("Failed to send password reset email:", mailErr.message);
      throw new Error("Failed to send password reset email");
    }

    return {
      message: "If an account with that email exists, an OTP has been sent",
    };
  },

  async resetPasswordWithOtp({ email, otp, otp_token, newPassword }) {
    if (!email || !otp || !newPassword) {
      throw new Error("Required fields missing");
    }

    const where = {
      email,
      used_at: null,
      expires_at: { [Op.gt]: new Date() },
    };
    if (otp_token) {
      where.otp_token = otp_token;
    }

    const rec = await PasswordResetOtp.findOne({
      where,
      order: [["createdAt", "DESC"]],
    });

    if (!rec) {
      throw new Error("Invalid or expired OTP");
    }

    if (rec.attempts >= MAX_OTP_ATTEMPTS) {
      await rec.update({ used_at: new Date() });
      throw new Error("Too many invalid OTP attempts. Please request a new code.");
    }

    const valid = await bcrypt.compare(String(otp), rec.otp_hash);
    if (!valid) {
      const nextAttempts = rec.attempts + 1;
      await rec.update({
        attempts: nextAttempts,
        used_at: nextAttempts >= MAX_OTP_ATTEMPTS ? new Date() : null,
      });
      throw new Error("Invalid OTP");
    }

    const user = await User.findOne({
      where: { email, is_active: true, deleted_by: null },
    });
    if (!user) throw new Error("User not found");

    const hashed = await bcrypt.hash(newPassword, 10);
    await user.update({ password: hashed, token: null });
    await rec.update({ used_at: new Date() });

    await UserSession.update(
      { revoked_at: new Date() },
      { where: { user_id: user.id, revoked_at: null } }
    );

    return { message: "Password reset successfully" };
  },

  async getPreferences(userId) {
    const [pref] = await UserPreference.findOrCreate({
      where: { user_id: userId },
      defaults: {
        user_id: userId,
        email_notifications: true,
        task_notifications: true,
        mention_notifications: true,
        attendance_reminders: true,
        daily_digest: "morning",
        timezone: "Asia/Kolkata",
        preferences_json: {
          language: "en",
          dateFormat: "dmy",
          timeFormat: "12",
          theme: "light",
          defaultView: "board",
        },
      },
    });
    const plain = typeof pref.get === "function" ? pref.get({ plain: true }) : pref;
    let prefsJson = plain.preferences_json;
    if (typeof prefsJson === "string") {
      try {
        prefsJson = JSON.parse(prefsJson);
      } catch {
        prefsJson = {};
      }
    }
    return { ...plain, preferences_json: prefsJson || {} };
  },

  async updatePreferences(userId, data) {
    const [pref] = await UserPreference.findOrCreate({
      where: { user_id: userId },
      defaults: { user_id: userId },
    });

    const existingJson =
      typeof pref.preferences_json === "string"
        ? (() => {
            try {
              return JSON.parse(pref.preferences_json);
            } catch {
              return {};
            }
          })()
        : pref.preferences_json || {};

    await pref.update({
      ...(data.email_notifications !== undefined
        ? { email_notifications: data.email_notifications }
        : {}),
      ...(data.task_notifications !== undefined
        ? { task_notifications: data.task_notifications }
        : {}),
      ...(data.mention_notifications !== undefined
        ? { mention_notifications: data.mention_notifications }
        : {}),
      ...(data.attendance_reminders !== undefined
        ? { attendance_reminders: data.attendance_reminders }
        : {}),
      ...(data.daily_digest !== undefined ? { daily_digest: data.daily_digest } : {}),
      ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
      ...(data.preferences_json !== undefined
        ? { preferences_json: { ...existingJson, ...data.preferences_json } }
        : {}),
    });

    return this.getPreferences(userId);
  },

  async updateMyProfile(userId, { username, phone }) {
    const user = await User.findByPk(userId);
    if (!user) throw new Error("User not found");

    const before = { username: user.username, phone: user.phone };
    const updates = {};
    if (username !== undefined) updates.username = username;
    if (phone !== undefined) updates.phone = phone;

    await user.update({ ...updates, updated_by: userId });

    // Sync Employee record if one exists with matching email
    if (user.email && (username !== undefined || phone !== undefined)) {
      const empUpdates = {};
      if (username !== undefined) empUpdates.name = username;
      if (phone !== undefined) empUpdates.phone = phone;
      await Employee.update(empUpdates, { where: { email: user.email } }).catch(
        () => {}
      );
    }

    await activityLogService.record({
      entity_type: "user",
      entity_id: user.id,
      action: "profile_updated",
      actor: { id: user.id, username: user.username, email: user.email },
      changes: { before, after: updates },
    });

    return this.getMe(userId);
  },

  async getSessions(userId, currentSessionId = null) {
    const sessions = await UserSession.findAll({
      where: {
        user_id: userId,
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      attributes: [
        "id",
        "user_agent",
        "ip_address",
        "expires_at",
        "createdAt",
        "updatedAt",
      ],
      order: [["updatedAt", "DESC"]],
    });

    return sessions.map((s) => {
      const plain = typeof s.get === "function" ? s.get({ plain: true }) : s;
      return {
        ...plain,
        is_current: currentSessionId ? String(plain.id) === String(currentSessionId) : false,
      };
    });
  },

  async revokeSession(userId, sessionId) {
    const session = await UserSession.findOne({
      where: { id: sessionId, user_id: userId, revoked_at: null },
    });
    if (!session) throw new Error("Active session not found");

    await session.update({ revoked_at: new Date() });

    await activityLogService.record({
      entity_type: "user",
      entity_id: userId,
      action: "session_revoked",
      actor: { id: userId },
      changes: { session_id: sessionId },
    });

    return { message: "Session revoked successfully" };
  },

  async setupTwoFactor(userId) {
    const user = await User.findByPk(userId);
    if (!user) throw new Error("User not found");

    const { secret, otpauthUrl } = generateTotpEnrollment(user.email);
    await user.update({
      totp_secret_encrypted: encryptSecret(secret),
      totp_enabled: false,
    });

    return { secret, otpauthUrl };
  },

  async verifyTwoFactor(userId, code) {
    const user = await User.findByPk(userId);
    if (!user || !user.totp_secret_encrypted) {
      throw new Error("2FA setup has not been initiated");
    }

    const secret = decryptSecret(user.totp_secret_encrypted);
    if (!secret || !verifyTotpCode(secret, code)) {
      throw new Error("Invalid verification code");
    }

    await user.update({ totp_enabled: true });

    await activityLogService.record({
      entity_type: "user",
      entity_id: user.id,
      action: "2fa_enabled",
      actor: { id: user.id, username: user.username },
    });

    return { enabled: true };
  },

  async disableTwoFactor(userId, code) {
    const user = await User.findByPk(userId);
    if (!user || !user.totp_enabled || !user.totp_secret_encrypted) {
      throw new Error("2FA is not currently enabled");
    }

    const secret = decryptSecret(user.totp_secret_encrypted);
    if (!secret || !verifyTotpCode(secret, code)) {
      throw new Error("Invalid verification code");
    }

    await user.update({
      totp_enabled: false,
      totp_secret_encrypted: null,
    });

    await activityLogService.record({
      entity_type: "user",
      entity_id: user.id,
      action: "2fa_disabled",
      actor: { id: user.id, username: user.username },
    });

    return { enabled: false };
  },
};

export default userService;
