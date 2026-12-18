import taskDiscussionService from "../service/taskdiscussion.service.js";
import taskService from "../service/task.service.js";
import Employee from "../../employee/models/employee.model.js";

function isAdminRole(role) {
  return role === "Admin" || role === "Super Admin";
}

function isAssignedToEmployee(task, employeeId) {
  if (!task || !employeeId) return false;
  if (
    Array.isArray(task.assignees) &&
    task.assignees.some((a) => String(a.id) === String(employeeId))
  ) {
    return true;
  }
  const raw = task.assigned_to;
  if (Array.isArray(raw)) {
    return raw.map(String).includes(String(employeeId));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map(String).includes(String(employeeId));
        }
      } catch {
        // fall through
      }
    }
    return trimmed === String(employeeId);
  }
  return false;
}

async function authorizeTaskAccess(taskId, user) {
  const task = await taskService.getById(taskId);
  if (isAdminRole(user?.role)) return true;

  let employeeId = user?.employee_id || null;
  if (!employeeId && user?.email) {
    const emp = await Employee.findOne({
      where: { email: user.email },
      attributes: ["id"],
    });
    employeeId = emp?.id || null;
  }

  if (
    employeeId &&
    task?.project?.project_lead &&
    String(task.project.project_lead) === String(employeeId)
  ) {
    return true;
  }

  return Boolean(employeeId && isAssignedToEmployee(task, employeeId));
}

const taskDiscussionController = {
  async addDiscussion(req, res) {
    try {
      const { task_id } = req.params;
      const { message } = req.body;

      const allowed = await authorizeTaskAccess(task_id, req.user);
      if (!allowed) {
        return res.sendError(
          "Forbidden: You do not have access to this task's discussions",
          403
        );
      }

      const user = req.user || {};
      const user_id = user.id;
      const user_name = user.name || user.username || "Unknown";
      const user_email = user.email || "";
      const user_role = user.role || "";
      const user_image = user.image_url || null;

      const attachments = [];
      if (req.file) {
        attachments.push({
          name: req.file.originalname,
          url: req.file.location,
          type: req.file.mimetype,
          key: req.file.key,
        });
      }

      const result = await taskDiscussionService.addDiscussion({
        task_id,
        user_id,
        user_name,
        user_email,
        user_role,
        user_image,
        message,
        attachments,
      });

      return res.sendSuccess(result, "Discussion added successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to add discussion");
    }
  },

  async getDiscussions(req, res) {
    try {
      const { task_id } = req.params;
      const allowed = await authorizeTaskAccess(task_id, req.user);
      if (!allowed) {
        return res.sendError(
          "Forbidden: You do not have access to this task's discussions",
          403
        );
      }

      const discussions = await taskDiscussionService.getDiscussionsByTask(task_id);
      return res.sendSuccess(discussions, "Discussions fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch discussions");
    }
  },

  async deleteDiscussion(req, res) {
    try {
      const { id } = req.params;
      const user_id = req.user?.id;
      const result = await taskDiscussionService.deleteDiscussion(id, user_id);
      return res.sendSuccess(result, "Discussion deleted successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to delete discussion");
    }
  },
};

export default taskDiscussionController;
