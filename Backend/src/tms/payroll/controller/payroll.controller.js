import payrollService from "../service/payroll.service.js";
import {
  upsertSalaryStructureSchema,
  generatePayrollRunSchema,
  updatePayslipAdjustmentsSchema,
  markPaidSchema,
} from "../dto/payroll.dto.js";

function handleError(res, err) {
  const status = err.statusCode || (err.name === "ZodError" ? 400 : 400);
  const message =
    err.name === "ZodError"
      ? err.issues?.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")
      : err.message || "Payroll operation failed";
  return res.status(status).json({ success: false, message });
}

const payrollController = {
  async listSalaryStructures(_req, res) {
    try {
      const data = await payrollService.listSalaryStructures();
      return res.status(200).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async upsertSalaryStructure(req, res) {
    try {
      const parsed = upsertSalaryStructureSchema.parse(req.body);
      const data = await payrollService.upsertSalaryStructure(
        req.params.employeeId,
        parsed,
        req.user
      );
      return res.status(200).json({
        success: true,
        message: "Salary structure saved successfully",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async listPayrollRuns(_req, res) {
    try {
      const data = await payrollService.listPayrollRuns();
      return res.status(200).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async generatePayrollRun(req, res) {
    try {
      const parsed = generatePayrollRunSchema.parse(req.body);
      const data = await payrollService.generatePayrollRun(parsed, req.user);
      return res.status(201).json({
        success: true,
        message: "Payroll run generated successfully",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getPayrollRunById(req, res) {
    try {
      const data = await payrollService.getPayrollRunById(req.params.id);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async recalculatePayrollRun(req, res) {
    try {
      const data = await payrollService.recalculatePayrollRun(
        req.params.id,
        req.user
      );
      return res.status(200).json({
        success: true,
        message: "Payroll run recalculated from attendance",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async updatePayslipAdjustments(req, res) {
    try {
      const parsed = updatePayslipAdjustmentsSchema.parse(req.body);
      const data = await payrollService.updatePayslipAdjustments(
        req.params.id,
        parsed,
        req.user
      );
      return res.status(200).json({
        success: true,
        message: "Payslip updated",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async approvePayrollRun(req, res) {
    try {
      const data = await payrollService.approvePayrollRun(req.params.id, req.user);
      return res.status(200).json({
        success: true,
        message: "Payroll run approved",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async markPayrollRunPaid(req, res) {
    try {
      const parsed = markPaidSchema.parse(req.body || {});
      const data = await payrollService.markPayrollRunPaid(
        req.params.id,
        parsed,
        req.user
      );
      return res.status(200).json({
        success: true,
        message: "Payroll run marked as Paid and employees notified",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async deleteDraftPayrollRun(req, res) {
    try {
      const data = await payrollService.deleteDraftPayrollRun(
        req.params.id,
        req.user
      );
      return res.status(200).json({
        success: true,
        message: "Draft payroll run deleted",
        data,
      });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getMyPayslips(req, res) {
    try {
      const data = await payrollService.getMyPayslips(req.user);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async getPayslipById(req, res) {
    try {
      const data = await payrollService.getPayslipById(req.params.id, req.user);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  },

  async exportPayrollRun(req, res) {
    try {
      const format = req.query.format === "csv" ? "csv" : "xlsx";
      const { buffer, contentType, filename } =
        await payrollService.exportPayrollRun(req.params.id, format);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(buffer);
    } catch (err) {
      return handleError(res, err);
    }
  },
};

export default payrollController;
