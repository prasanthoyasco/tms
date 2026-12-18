import express from "express";
import employeeController from "../controller/employee.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import { validate } from "../../../middleware/validate.js";
import {
  createEmployeeSchema,
  updateEmployeeSchema,
} from "../dto/employee.dto.js";
import multer from "multer";

const upload = multer();
const router = express.Router();


router.post(
  "/employee",
  verifyToken(["Admin", "Super Admin"]),
  validate(createEmployeeSchema),
  employeeController.create
);

/**
 * ✅ Bulk Upload Employees
 * Access: Admin, Super Admin
 */
router.post(
  "/employee-bulk-upload",
  verifyToken(["Admin", "Super Admin"]),
  upload.single("file"),
  employeeController.bulkUpload
);

/**
 * ✅ Get All Employees (with filters, pagination)
 * Access: All authenticated users
 */
router.get(
  "/employee",
  verifyToken(),
  employeeController.getAll
);

/**
 * ✅ Get Employee by ID
 * Access: All authenticated users
 */
router.get(
  "/employee/:id",
  verifyToken(),
  employeeController.getById
);

/**
 * ✅ Update Employee
 * Access: Admin, Super Admin
 */
router.put(
  "/employee/:id",
  verifyToken(["Admin", "Super Admin"]),
  validate(updateEmployeeSchema),
  employeeController.update
);

/**
 * ✅ Soft Delete Employee
 * Access: Admin, Super Admin
 */
router.delete(
  "/employee/:id",
  verifyToken(["Admin", "Super Admin"]),
  employeeController.delete
);

/**
 * ✅ Restore Deleted Employee
 * Access: Admin, Super Admin
 */
router.patch(
  "/employee/:id/restore",
  verifyToken(["Admin", "Super Admin"]),
  employeeController.restore
);

export default router;
