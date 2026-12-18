import express from "express";
import employeeRoutes from "./employee.routes.js";
import attendanceRoutes from "./attendance.routes.js";

const router = express.Router();

router.use("/employee", employeeRoutes);
router.use("/employee", attendanceRoutes);

export default router;