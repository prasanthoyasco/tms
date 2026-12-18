import { Router } from "express";
import userController from "../controller/user.controller.js";
import { verifyToken } from "../../middleware/auth.js";
import {
  loginRateLimiter,
  otpRateLimiter,
} from "../../middleware/rateLimiters.js";

const router = Router();

// Public auth routes (rate-limited)
router.post("/login", loginRateLimiter, userController.loginUser);
router.post("/refresh-token", loginRateLimiter, userController.refreshAccessToken);
router.post("/forgot-password", otpRateLimiter, userController.sendPasswordResetOtp);
router.post("/reset-password", otpRateLimiter, userController.resetPasswordWithOtp);

// Protected routes (Require valid active session token)
router.post("/logout", verifyToken(), userController.logoutUser);
router.get("/me/profile", verifyToken(), userController.getMe);
router.patch("/me/profile", verifyToken(), userController.updateMyProfile);
router.post("/change-password", verifyToken(), userController.changePassword);
router.get("/preferences", verifyToken(), userController.getPreferences);
router.put("/preferences", verifyToken(), userController.updatePreferences);
router.get("/sessions", verifyToken(), userController.getSessions);
router.delete("/sessions/:id", verifyToken(), userController.revokeSession);
router.post(
  "/2fa/setup",
  verifyToken(["Admin", "Super Admin"]),
  userController.setupTwoFactor
);
router.post(
  "/2fa/verify",
  verifyToken(["Admin", "Super Admin"]),
  userController.verifyTwoFactor
);
router.post(
  "/2fa/disable",
  verifyToken(["Admin", "Super Admin"]),
  userController.disableTwoFactor
);

// Admin-only routes
router.post("/", verifyToken(["Admin", "Super Admin"]), userController.createUser);
router.get("/", verifyToken(["Admin", "Super Admin"]), userController.getUsers);
router.get("/:id", verifyToken(["Admin", "Super Admin"]), userController.getUserById);
router.put("/:id", verifyToken(["Admin", "Super Admin"]), userController.updateUserById);
router.delete("/:id", verifyToken(["Admin", "Super Admin"]), userController.softDeleteUser);
router.patch("/:id/restore", verifyToken(["Admin", "Super Admin"]), userController.restoreUser);

export default router;
