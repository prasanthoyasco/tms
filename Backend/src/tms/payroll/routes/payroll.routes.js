import express from "express";
import payrollController from "../controller/payroll.controller.js";
import { verifyToken } from "../../../middleware/auth.js";

const router = express.Router();
const ADMIN_ROLES = ["Super Admin", "Admin"];
const ALL_ROLES = ["Super Admin", "Admin", "employee"];

// Salary structures (Admin only)
router.get(
  "/structures",
  verifyToken(ADMIN_ROLES),
  payrollController.listSalaryStructures
);
router.put(
  "/structures/:employeeId",
  verifyToken(ADMIN_ROLES),
  payrollController.upsertSalaryStructure
);

// Payroll runs (Admin only)
router.get("/runs", verifyToken(ADMIN_ROLES), payrollController.listPayrollRuns);
router.post(
  "/runs/generate",
  verifyToken(ADMIN_ROLES),
  payrollController.generatePayrollRun
);
router.get(
  "/runs/:id",
  verifyToken(ADMIN_ROLES),
  payrollController.getPayrollRunById
);
router.post(
  "/runs/:id/recalculate",
  verifyToken(ADMIN_ROLES),
  payrollController.recalculatePayrollRun
);
router.patch(
  "/runs/:id/approve",
  verifyToken(ADMIN_ROLES),
  payrollController.approvePayrollRun
);
router.patch(
  "/runs/:id/mark-paid",
  verifyToken(ADMIN_ROLES),
  payrollController.markPayrollRunPaid
);
router.delete(
  "/runs/:id",
  verifyToken(ADMIN_ROLES),
  payrollController.deleteDraftPayrollRun
);
router.get(
  "/runs/:id/export",
  verifyToken(ADMIN_ROLES),
  payrollController.exportPayrollRun
);

// Payslips
router.get(
  "/payslips/me",
  verifyToken(ALL_ROLES),
  payrollController.getMyPayslips
);
router.get(
  "/payslips/:id",
  verifyToken(ALL_ROLES),
  payrollController.getPayslipById
);
router.patch(
  "/payslips/:id/adjustments",
  verifyToken(ADMIN_ROLES),
  payrollController.updatePayslipAdjustments
);

export default router;
