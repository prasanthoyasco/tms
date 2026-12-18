import dashboardService from "../service/dashboard.service.js";
import Employee from "../../employee/models/employee.model.js";

const dashboardController = {
  /**
   * Get Admin Dashboard
   */
  async getAdminDashboard(req, res) {
    try {
      const dashboard = await dashboardService.getAdminDashboard();
      return res.sendSuccess(dashboard, "Admin dashboard retrieved successfully");
    } catch (error) {
      console.error("Error in getAdminDashboard:", error);
      return res.sendError(error.message || "Failed to fetch admin dashboard");
    }
  },

  /**
   * Get Employee Dashboard
   */
  async getEmployeeDashboard(req, res) {
    try {
      const isAdmin =
        req.user?.role === "Admin" || req.user?.role === "Super Admin";

      let ownEmployeeId = req.user?.employee_id || null;
      if (!ownEmployeeId && req.user?.email && req.user?.role === "employee") {
        const emp = await Employee.findOne({
          where: { email: req.user.email },
          attributes: ["id"],
        });
        ownEmployeeId = emp?.id || null;
      }

      if (!isAdmin && req.params.employeeId && req.params.employeeId !== ownEmployeeId) {
        return res.sendError("Forbidden: Cannot view another employee's dashboard", 403);
      }

      const employeeId = isAdmin
        ? req.params.employeeId || ownEmployeeId
        : ownEmployeeId;

      if (!employeeId) {
        return res.sendError("Employee ID not found", 404);
      }

      const dashboard = await dashboardService.getEmployeeDashboard(employeeId);
      return res.sendSuccess(dashboard, "Employee dashboard retrieved successfully");
    } catch (error) {
      console.error("Error in getEmployeeDashboard:", error);
      return res.sendError(error.message || "Failed to fetch employee dashboard");
    }
  },
};

export default dashboardController;
