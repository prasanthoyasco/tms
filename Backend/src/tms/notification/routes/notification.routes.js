import express from "express";
import notificationController from "../controller/notification.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import env from "../../../config/env.js";

const router = express.Router();

const blockInProduction = (req, res, next) => {
  if (env.isProduction) {
    return res.sendError("Route not available in production", 404);
  }
  return next();
};

// Public endpoint - no authentication required
router.get("/push/public-key", notificationController.getPublicKey);

// Apply authentication to all other notification routes
router.use(verifyToken());
router.post("/push/subscribe", notificationController.subscribe);
router.post("/push/unsubscribe", notificationController.unsubscribe);

// Diagnostics / test endpoints restricted to Admins (and test endpoints disabled in prod)
router.get(
  "/push/diagnostics",
  verifyToken(["Admin", "Super Admin"]),
  notificationController.getPushDiagnostics
);
router.post(
  "/push/test",
  blockInProduction,
  verifyToken(["Admin", "Super Admin"]),
  notificationController.testPushNotification
);
router.post(
  "/push/test-employee",
  blockInProduction,
  verifyToken(["Admin", "Super Admin"]),
  notificationController.testEmployeeNotification
);

// Notification management routes
router.get("/", notificationController.getNotifications);
router.get("/unread-count", notificationController.getUnreadCount);
router.get("/recent", notificationController.getRecentNotifications);
router.get("/stats", notificationController.getStats);
router.get("/:id", notificationController.getById);

router.patch("/:id/read", notificationController.markAsRead);
router.patch("/mark-all-read", notificationController.markAllAsRead);

router.delete("/:id", notificationController.deleteNotification);
router.delete("/", notificationController.deleteAllNotifications);

export default router;
