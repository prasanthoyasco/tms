import express from "express";
import reportController from "./report.controller.js";
import { verifyToken } from "../../middleware/auth.js";

const router = express.Router();

router.get(
  "/summary",
  verifyToken(["Admin", "Super Admin", "employee"]),
  reportController.summary
);

router.get(
  "/export",
  verifyToken(["Admin", "Super Admin", "employee"]),
  reportController.exportReport
);

export default router;
