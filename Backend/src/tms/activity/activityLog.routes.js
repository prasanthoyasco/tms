import express from "express";
import { verifyToken } from "../../middleware/auth.js";
import activityLogService from "./activityLog.service.js";
import taskService from "../task/service/task.service.js";
import projectService from "../project/service/project.service.js";
import Employee from "../employee/models/employee.model.js";

const router = express.Router();

function isAdminRole(role) {
  return role === "Admin" || role === "Super Admin";
}

async function resolveEmployeeId(user) {
  if (user?.employee_id) return user.employee_id;
  if (!user?.email) return null;
  const emp = await Employee.findOne({
    where: { email: user.email },
    attributes: ["id"],
  });
  return emp?.id || null;
}

router.get("/", verifyToken(), async (req, res) => {
  try {
    const { entity_type, entity_id, actor_id, action, page, limit } = req.query;

    if (!isAdminRole(req.user?.role)) {
      if (!entity_type || !entity_id) {
        return res.sendError(
          "Forbidden: Global audit logs are restricted to Admins",
          403
        );
      }

      const employeeId = await resolveEmployeeId(req.user);
      if (!employeeId) {
        return res.sendError("Forbidden", 403);
      }

      if (entity_type === "task") {
        const task = await taskService.getById(entity_id);
        const isLead =
          task?.project?.project_lead &&
          String(task.project.project_lead) === String(employeeId);
        const isAssignee =
          Array.isArray(task.assigned_to) &&
          task.assigned_to.map(String).includes(String(employeeId));
        if (!isLead && !isAssignee) {
          return res.sendError("Forbidden: No access to this task's activity", 403);
        }
      } else if (entity_type === "project") {
        const project = await projectService.getById(entity_id);
        const isLead = String(project.project_lead) === String(employeeId);
        const isMember =
          Array.isArray(project.team_members) &&
          project.team_members.map(String).includes(String(employeeId));
        if (!isLead && !isMember) {
          return res.sendError("Forbidden: No access to this project's activity", 403);
        }
      } else {
        return res.sendError("Forbidden", 403);
      }
    }

    const result = await activityLogService.list({
      entity_type,
      entity_id,
      actor_id,
      action,
      page,
      limit,
    });
    return res.sendSuccess(result, "Activity logs fetched successfully");
  } catch (err) {
    return res.sendError(
      err.message || "Failed to fetch activity logs",
      err.statusCode || 500
    );
  }
});

export default router;
