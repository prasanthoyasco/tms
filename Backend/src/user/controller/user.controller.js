import userService from "../service/user.service.js";
import {
  registerSchema,
  userLoginSchema,
  updateUserSchema,
  refreshTokenSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  userPreferencesSchema,
  updateProfileSchema,
  totpVerifySchema,
} from "../dto/user.dto.js";

const userController = {
  async createUser(req, res) {
    try {
      const data = registerSchema.body.parse(req.body);
      const result = await userService.createUser({
        ...data,
        created_by: req.user?.id,
      });
      return res.sendSuccess(result, "User created", null, 201);
    } catch (err) {
      return res.sendError(err.message || "Failed to create user", err.statusCode || 400);
    }
  },

  async getUsers(req, res) {
    try {
      const users = await userService.getUsers(req.query);
      return res.sendSuccess(users, "Users fetched successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to fetch users", err.statusCode || 500);
    }
  },

  async getUserById(req, res) {
    try {
      const user = await userService.getUserById(req.params.id);
      return res.sendSuccess(user, "User fetched successfully");
    } catch (err) {
      return res.sendError(err.message || "User not found", err.statusCode || 404);
    }
  },

  async getMe(req, res) {
    try {
      const user = await userService.getMe(req.user.id);
      return res.sendSuccess(user, "Profile fetched successfully");
    } catch (err) {
      return res.sendError(err.message || "User not found", err.statusCode || 404);
    }
  },

  async loginUser(req, res) {
    try {
      const data = userLoginSchema.body.parse(req.body);
      const result = await userService.loginUser(data, {
        userAgent: req.headers["user-agent"],
        ipAddress: req.ip,
      });
      return res.sendSuccess(result, result.message || "Login success");
    } catch (err) {
      return res.sendError(err.message || "Invalid credentials", err.statusCode || 401);
    }
  },

  async updateUserById(req, res) {
    try {
      const data = updateUserSchema.body.parse(req.body);
      const user = await userService.updateUserById(
        req.params.id,
        data,
        req.user.id
      );
      return res.sendSuccess({ user }, "User updated");
    } catch (err) {
      return res.sendError(err.message || "Failed to update user", err.statusCode || 400);
    }
  },

  async softDeleteUser(req, res) {
    try {
      await userService.softDeleteUser(req.params.id, req.user.id);
      return res.sendSuccess({ deleted: true }, "User soft deleted");
    } catch (err) {
      return res.sendError(err.message || "Failed to delete user", err.statusCode || 400);
    }
  },

  async restoreUser(req, res) {
    try {
      await userService.restoreUser(req.params.id);
      return res.sendSuccess({ restored: true }, "User restored");
    } catch (err) {
      return res.sendError(err.message || "Failed to restore user", err.statusCode || 400);
    }
  },

  async refreshAccessToken(req, res) {
    try {
      const { refreshToken } = refreshTokenSchema.body.parse(req.body);
      const tokens = await userService.refreshAccessToken(refreshToken, {
        userAgent: req.headers["user-agent"],
        ipAddress: req.ip,
      });
      return res.sendSuccess(tokens, "Token refreshed");
    } catch (err) {
      return res.sendError(err.message || "Invalid refresh token", err.statusCode || 401);
    }
  },

  async logoutUser(req, res) {
    try {
      await userService.logoutUser(req.user.id, req.user.sid);
      return res.sendSuccess({ loggedOut: true }, "Logged out");
    } catch (err) {
      return res.sendError(err.message || "Failed to logout", err.statusCode || 400);
    }
  },

  async changePassword(req, res) {
    try {
      const { oldPassword, newPassword } = changePasswordSchema.body.parse(
        req.body
      );
      await userService.changePassword(req.user.id, oldPassword, newPassword);
      return res.sendSuccess({ changed: true }, "Password changed");
    } catch (err) {
      return res.sendError(err.message || "Failed to change password", err.statusCode || 400);
    }
  },

  async sendPasswordResetOtp(req, res) {
    try {
      const { email } = forgotPasswordSchema.body.parse(req.body);
      const result = await userService.sendPasswordResetOtp(email);
      return res.sendSuccess({}, result.message);
    } catch (err) {
      return res.sendError(err.message || "Failed to send OTP", err.statusCode || 400);
    }
  },

  async resetPasswordWithOtp(req, res) {
    try {
      const payload = resetPasswordSchema.body.parse(req.body);
      await userService.resetPasswordWithOtp(payload);
      return res.sendSuccess({ reset: true }, "Password reset successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to reset password", err.statusCode || 400);
    }
  },

  async getPreferences(req, res) {
    try {
      const prefs = await userService.getPreferences(req.user.id);
      return res.sendSuccess(prefs, "Preferences fetched successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to fetch preferences", 400);
    }
  },

  async updatePreferences(req, res) {
    try {
      const payload = userPreferencesSchema.body.parse(req.body);
      const prefs = await userService.updatePreferences(req.user.id, payload);
      return res.sendSuccess(prefs, "Preferences updated successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to update preferences", 400);
    }
  },

  async updateMyProfile(req, res) {
    try {
      const payload = updateProfileSchema.body.parse(req.body);
      const user = await userService.updateMyProfile(req.user.id, payload);
      return res.sendSuccess(user, "Profile updated successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to update profile", 400);
    }
  },

  async getSessions(req, res) {
    try {
      const sessions = await userService.getSessions(req.user.id, req.user.sid);
      return res.sendSuccess(sessions, "Active sessions fetched successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to fetch sessions", 500);
    }
  },

  async revokeSession(req, res) {
    try {
      const result = await userService.revokeSession(req.user.id, req.params.id);
      return res.sendSuccess(result, "Session revoked successfully");
    } catch (err) {
      return res.sendError(err.message || "Failed to revoke session", 400);
    }
  },

  async setupTwoFactor(req, res) {
    try {
      const result = await userService.setupTwoFactor(req.user.id);
      return res.sendSuccess(result, "2FA setup initialized");
    } catch (err) {
      return res.sendError(err.message || "Failed to setup 2FA", 400);
    }
  },

  async verifyTwoFactor(req, res) {
    try {
      const { code } = totpVerifySchema.body.parse(req.body);
      const result = await userService.verifyTwoFactor(req.user.id, code);
      return res.sendSuccess(result, "Two-factor authentication enabled");
    } catch (err) {
      return res.sendError(err.message || "Invalid 2FA code", 400);
    }
  },

  async disableTwoFactor(req, res) {
    try {
      const { code } = totpVerifySchema.body.parse(req.body);
      const result = await userService.disableTwoFactor(req.user.id, code);
      return res.sendSuccess(result, "Two-factor authentication disabled");
    } catch (err) {
      return res.sendError(err.message || "Failed to disable 2FA", 400);
    }
  },
};

export default userController;
