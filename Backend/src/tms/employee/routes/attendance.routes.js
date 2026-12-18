import express from "express";
import attendanceController from "../controller/attendance.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import { validate } from "../../../middleware/validate.js";
import {
  createAttendanceSchema,
  updateAttendanceSchema,
} from "../dto/attendance.dto.js";

const router = express.Router();

router.post(
  "/attendance",
  verifyToken(),
  validate(createAttendanceSchema),
  attendanceController.create
);

router.get(
  "/attendance",
  verifyToken(),
  attendanceController.getAll
);

router.get(
  "/attendancetoday",
  verifyToken(),
  attendanceController.getToday
);

router.get(
  "/attendance/:id",
  verifyToken(),
  attendanceController.getById
);

router.put(
  "/attendance/:id",
  verifyToken(["Admin", "Super Admin"]),
  validate(updateAttendanceSchema),
  attendanceController.update
);

router.delete(
  "/attendance/:id",
  verifyToken(["Admin", "Super Admin"]),
  attendanceController.delete
);

router.patch(
  "/attendance/:id/restore",
  verifyToken(["Admin", "Super Admin"]),
  attendanceController.restore
);

export default router;
