// src/modules/project/routes/project.routes.js
import express from "express";
import projectController from "../controller/project.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import { validate } from "../../../middleware/validate.js";
import {
  createProjectSchema,
  updateProjectSchema,
} from "../dto/project.dto.js";

import { uploadDocument } from "../../../middleware/uploadDocument.js";

const router = express.Router();

/**
 * ✅ Create Project
 * Access: Admin, Super Admin
 */
router.post(
  "/project",
  verifyToken(["Admin", "Super Admin"]),
  ...uploadDocument("document"),
  validate(createProjectSchema),
  projectController.create
);

/**
 * ✅ Get All Projects (filters, pagination)
 * Access: All authenticated users
 */
router.get(
  "/project",
  verifyToken(),
  projectController.getAll
);

/**
 * ✅ Get Project by ID
 * Access: All authenticated users
 */
router.get(
  "/project/:id",
  verifyToken(),
  projectController.getById
);

/**
 * ✅ Get Project Time Report (Date-wise & Employee-wise)
 * Access: Admin, Super Admin, or project-scoped Project Lead (checked in controller)
 *
 * Example:
 * GET /project/:id/time-report?from=2025-01-01&to=2025-01-31
 */
router.get(
  "/project/:id/time-report",
  verifyToken(["Admin", "Super Admin", "employee"]),
  projectController.timeReport
);

/**
 * ✅ Update Project
 * Access: Admin, Super Admin
 */
router.put(
  "/project/:id",
  verifyToken(["Admin", "Super Admin"]),
  ...uploadDocument("document"),
  validate(updateProjectSchema),
  projectController.update
);

/**
 * ✅ Soft Delete Project
 * Access: Admin, Super Admin
 */
router.delete(
  "/project/:id",
  verifyToken(["Admin", "Super Admin"]),
  projectController.delete
);

/**
 * ✅ Restore Deleted Project
 * Access: Admin, Super Admin
 */
router.patch(
  "/project/:id/restore",
  verifyToken(["Admin", "Super Admin"]),
  projectController.restore
);

router.delete(
  "/project/:id/attachments",
  verifyToken(["Admin", "Super Admin"]),
  projectController.deleteAttachment
);

export default router;
