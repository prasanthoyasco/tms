import reportService from "./report.service.js";
import Employee from "../employee/models/employee.model.js";
import Project from "../project/models/project.models.js";

function isAdminRole(role) {
  return role === "Admin" || role === "Super Admin";
}

async function resolveScopedProjectIds(user) {
  if (isAdminRole(user?.role)) return null; // unrestricted

  let employeeId = user?.employee_id || null;
  if (!employeeId && user?.email) {
    const emp = await Employee.findOne({
      where: { email: user.email },
      attributes: ["id"],
    });
    employeeId = emp?.id || null;
  }

  if (!employeeId) return [];

  const ledProjects = await Project.findAll({
    where: { project_lead: employeeId },
    attributes: ["id"],
    raw: true,
  });

  return ledProjects.map((p) => p.id);
}

const reportController = {
  async summary(req, res) {
    try {
      const { from, to, department, period } = req.query;

      if (from && isNaN(Date.parse(from))) {
        return res.sendError("Invalid 'from' date", 400);
      }
      if (to && isNaN(Date.parse(to))) {
        return res.sendError("Invalid 'to' date", 400);
      }

      const scopedProjectIds = await resolveScopedProjectIds(req.user);
      if (Array.isArray(scopedProjectIds) && scopedProjectIds.length === 0) {
        return res.sendError(
          "Forbidden: Reports are restricted to Admins and Project Leads",
          403
        );
      }

      const data = await reportService.getSummary({
        from,
        to,
        department,
        period: period === "monthly" ? "monthly" : "weekly",
        scopedProjectIds,
      });

      return res.sendSuccess(data, "Report summary fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to generate report summary",
        error.statusCode || 500
      );
    }
  },

  async exportReport(req, res) {
    try {
      const { format = "csv", from, to, department } = req.query;
      const normalizedFormat = String(format).toLowerCase();
      if (!["csv", "xlsx"].includes(normalizedFormat)) {
        return res.sendError("Invalid export format. Use 'csv' or 'xlsx'.", 400);
      }

      if (from && isNaN(Date.parse(from))) {
        return res.sendError("Invalid 'from' date", 400);
      }
      if (to && isNaN(Date.parse(to))) {
        return res.sendError("Invalid 'to' date", 400);
      }

      const scopedProjectIds = await resolveScopedProjectIds(req.user);
      if (Array.isArray(scopedProjectIds) && scopedProjectIds.length === 0) {
        return res.sendError(
          "Forbidden: Report exports are restricted to Admins and Project Leads",
          403
        );
      }

      const rows = await reportService.getExportRows({
        from,
        to,
        department,
        scopedProjectIds,
      });
      const { buffer, contentType, extension } = reportService.buildExportBuffer(
        rows,
        normalizedFormat
      );

      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="tms-report-${dateTag}.${extension}"`
      );
      return res.status(200).send(buffer);
    } catch (error) {
      return res.sendError(
        error.message || "Failed to export report",
        error.statusCode || 500
      );
    }
  },
};

export default reportController;
