import express from "express";
import taskController from "../controller/task.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import { validate } from "../../../middleware/validate.js";
import {
  createTaskSchema,
  updateTaskSchema,
  createSubtaskSchema,
  updateSubtaskSchema,
  createManualTimingSchema,
  createDependencySchema,
} from "../dto/task.dto.js";
import { uploadDocument } from "../../../middleware/uploadDocument.js";

const router = express.Router();

/**
 * Create Task
 * Access: Admin, Super Admin, or project-scoped Project Lead (checked in controller)
 */
router.post(
  "/task",
  verifyToken(["Admin", "Super Admin", "employee"]),
  ...uploadDocument("document"),
  validate(createTaskSchema),
  taskController.create
);

/**
 * Get All Tasks (filters, pagination)
 */
router.get("/task", verifyToken(), taskController.getAll);

/**
 * Get Tasks by Project (placed before /task/:id to avoid shadowing)
 */
router.get(
  "/task/project/:project_id",
  verifyToken(),
  taskController.getByProject
);

/**
 * Get Current Employee's Tasks
 */
router.get(
  "/task/employee/me",
  verifyToken(["employee"]),
  taskController.getByEmployee
);

/**
 * Get Task by ID
 */
router.get("/task/:id", verifyToken(), taskController.getById);

/**
 * Update Task
 * Access: Admin, Super Admin, Project Lead (project-scoped), or assigned employee (restricted fields)
 */
router.put(
  "/task/:id",
  verifyToken(["Admin", "Super Admin", "employee"]),
  ...uploadDocument("document"),
  validate(updateTaskSchema),
  taskController.update
);

/**
 * Soft Delete Task
 */
router.delete(
  "/task/:id",
  verifyToken(["Admin", "Super Admin"]),
  taskController.delete
);

/**
 * Restore Deleted Task
 */
router.patch(
  "/task/:id/restore",
  verifyToken(["Admin", "Super Admin"]),
  taskController.restore
);

/**
 * 4.1 Subtasks CRUD
 */
router.post(
  "/task/:id/subtasks",
  verifyToken(["Admin", "Super Admin", "employee"]),
  validate(createSubtaskSchema),
  taskController.createSubtask
);

router.patch(
  "/task/:id/subtasks/:subtaskId",
  verifyToken(["Admin", "Super Admin", "employee"]),
  validate(updateSubtaskSchema),
  taskController.updateSubtask
);

router.delete(
  "/task/:id/subtasks/:subtaskId",
  verifyToken(["Admin", "Super Admin", "employee"]),
  taskController.deleteSubtask
);

/**
 * 4.2 Manual Time Logging & Timing History
 */
router.get(
  "/task/:id/timings",
  verifyToken(["Admin", "Super Admin", "employee"]),
  taskController.getTimings
);

router.post(
  "/task/:id/timings",
  verifyToken(["Admin", "Super Admin", "employee"]),
  validate(createManualTimingSchema),
  taskController.addTiming
);

/**
 * 4.4 Task Dependencies
 */
router.post(
  "/task/:id/dependencies",
  verifyToken(["Admin", "Super Admin", "employee"]),
  validate(createDependencySchema),
  taskController.addDependency
);

router.delete(
  "/task/:id/dependencies/:dependsOnTaskId",
  verifyToken(["Admin", "Super Admin", "employee"]),
  taskController.removeDependency
);

/**
 * 7.2 Delete Task Attachment (removes metadata + Spaces object)
 */
router.delete(
  "/task/:id/attachments",
  verifyToken(["Admin", "Super Admin", "employee"]),
  taskController.deleteAttachment
);

export default router;
