import express from "express";
import dashboardController from "../controller/dashboard.controller.js";
import { verifyToken } from "../../../middleware/auth.js";

const router = express.Router();

// Admin dashboard (Admin & Super Admin only)
router.get(
  "/admin",
  verifyToken(["Admin", "Super Admin"]),
  dashboardController.getAdminDashboard
);

// Employee dashboard (self for employees, or any employeeId for Admins)
router.get("/employee", verifyToken(), dashboardController.getEmployeeDashboard);
router.get(
  "/employee/:employeeId",
  verifyToken(),
  dashboardController.getEmployeeDashboard
);

export default router;
