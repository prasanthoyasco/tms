import taskService from "../service/task.service.js";
import Employee from "../../employee/models/employee.model.js";
import Project from "../../project/models/project.models.js";
import parseZodSchema from "../../../utils/zodPharser.js";
import {
  createTaskSchema,
  updateTaskSchema,
  createSubtaskSchema,
  updateSubtaskSchema,
  createManualTimingSchema,
  createDependencySchema,
} from "../dto/task.dto.js";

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
        // fall through to exact string compare
      }
    }
    return trimmed === String(employeeId);
  }
  return false;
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

async function isProjectLeadForProject(projectId, employeeId) {
  if (!projectId || !employeeId) return false;
  const project = await Project.findByPk(projectId, {
    attributes: ["id", "project_lead"],
  });
  return Boolean(project && String(project.project_lead) === String(employeeId));
}

async function canAccessTask(task, user) {
  if (isAdminRole(user?.role)) return { allowed: true, isLead: true, employeeId: null };
  const employeeId = await resolveEmployeeId(user);
  if (!employeeId) return { allowed: false, isLead: false, employeeId: null };

  const isLead =
    (task?.project?.project_lead &&
      String(task.project.project_lead) === String(employeeId)) ||
    (await isProjectLeadForProject(task?.project_id, employeeId));

  const isAssignee = isAssignedToEmployee(task, employeeId);
  return { allowed: isLead || isAssignee, isLead, employeeId };
}

const EMPLOYEE_ALLOWED_UPDATE_FIELDS = new Set([
  "status",
  "notes",
  "timetaken",
  "total_hours",
]);

const taskController = {
  async create(req, res) {
    try {
      const taskData = await parseZodSchema(createTaskSchema, req.body);

      // Project-scoped lead check: Admin/Super Admin OR project lead of target project
      if (!isAdminRole(req.user?.role)) {
        const employeeId = await resolveEmployeeId(req.user);
        const isLead = await isProjectLeadForProject(taskData.project_id, employeeId);
        if (!isLead) {
          return res.sendError(
            "Forbidden: Only Admins or the Project Lead can create tasks in this project",
            403
          );
        }
      }

      if (req.file) {
        taskData.attachments = [
          {
            name: req.file.originalname,
            url: req.file.location,
            type: req.file.mimetype,
            key: req.file.key,
          },
        ];
      }

      taskData.created_by = req.user?.id;
      taskData.created_by_name = req.user?.username;
      taskData.created_by_email = req.user?.email;

      const task = await taskService.create(taskData, req.user);
      const fullTask = await taskService.getById(task.id);

      return res.sendSuccess(fullTask, "Task created successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to create task",
        error.statusCode || 400
      );
    }
  },

  async getAll(req, res) {
    try {
      const query = { ...req.query };

      if (!isAdminRole(req.user?.role)) {
        const employeeId = await resolveEmployeeId(req.user);
        if (!employeeId) {
          return res.sendError("Employee record not found", 404);
        }
        const leadProjects = await Project.findAll({
          where: { project_lead: employeeId },
          attributes: ["id"],
          raw: true,
        });
        query.assigned_to = employeeId;
        query.lead_project_ids = leadProjects.map((p) => p.id);
      }

      const tasks = await taskService.getAll(query);
      return res.sendSuccess(tasks, "Tasks fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch tasks",
        error.statusCode || 500
      );
    }
  },

  async getById(req, res) {
    try {
      const { id } = req.params;
      const task = await taskService.getById(id);

      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError(
          "Forbidden: You do not have access to this task",
          403
        );
      }

      return res.sendSuccess(task, "Task fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch task",
        error.statusCode || 500
      );
    }
  },

  async update(req, res) {
    try {
      const { id } = req.params;
      const rawData = await parseZodSchema(updateTaskSchema, req.body);

      let data = rawData;
      const existingTask = await taskService.getById(id);

      if (!isAdminRole(req.user?.role)) {
        const access = await canAccessTask(existingTask, req.user);
        if (!access.allowed) {
          return res.sendError(
            "Forbidden: You can only update tasks assigned to you or in your led projects",
            403
          );
        }

        if (!access.isLead) {
          if (req.file) {
            return res.sendError(
              "Forbidden: Employees cannot upload task-level attachments",
              403
            );
          }

          const disallowedFields = Object.keys(rawData).filter(
            (k) => !EMPLOYEE_ALLOWED_UPDATE_FIELDS.has(k)
          );
          if (disallowedFields.length > 0) {
            return res.sendError(
              `Forbidden: Employees cannot modify fields: ${disallowedFields.join(", ")}`,
              403
            );
          }

          data = {};
          for (const key of EMPLOYEE_ALLOWED_UPDATE_FIELDS) {
            if (rawData[key] !== undefined) {
              data[key] = rawData[key];
            }
          }
        } else {
          // Project lead cannot reassign task to a different project they don't lead
          if (
            rawData.project_id &&
            String(rawData.project_id) !== String(existingTask.project_id)
          ) {
            const leadsTarget = await isProjectLeadForProject(
              rawData.project_id,
              access.employeeId
            );
            if (!leadsTarget) {
              return res.sendError(
                "Forbidden: You cannot move a task to a project you do not lead",
                403
              );
            }
          }
          if (req.file) {
            const existingAttachments = existingTask.attachments || [];
            data.attachments = [
              ...existingAttachments,
              {
                name: req.file.originalname,
                url: req.file.location,
                type: req.file.mimetype,
                key: req.file.key,
              },
            ];
          }
        }
      } else if (req.file) {
        const existingAttachments = existingTask.attachments || [];

        data.attachments = [
          ...existingAttachments,
          {
            name: req.file.originalname,
            url: req.file.location,
            type: req.file.mimetype,
            key: req.file.key,
          },
        ];
      }

      data.updated_by = req.user?.id;
      data.updated_by_name = req.user?.username;
      data.updated_by_email = req.user?.email;

      await taskService.update(id, data, req.user);

      const updatedTask = await taskService.getById(id);
      return res.sendSuccess(updatedTask, "Task updated successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to update task",
        error.statusCode || 400
      );
    }
  },

  async createSubtask(req, res) {
    try {
      const { id } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError("Forbidden: You do not have access to this task", 403);
      }

      const data = await parseZodSchema(createSubtaskSchema, req.body);
      const subtask = await taskService.createSubtask(id, data, req.user);
      return res.sendSuccess(subtask, "Subtask created successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to create subtask",
        error.statusCode || 400
      );
    }
  },

  async updateSubtask(req, res) {
    try {
      const { id, subtaskId } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError("Forbidden: You do not have access to this task", 403);
      }

      const data = await parseZodSchema(updateSubtaskSchema, req.body);
      const subtask = await taskService.updateSubtask(id, subtaskId, data, req.user);
      return res.sendSuccess(subtask, "Subtask updated successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to update subtask",
        error.statusCode || 400
      );
    }
  },

  async deleteSubtask(req, res) {
    try {
      const { id, subtaskId } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError("Forbidden: You do not have access to this task", 403);
      }

      const result = await taskService.deleteSubtask(id, subtaskId);
      return res.sendSuccess(result, "Subtask deleted successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete subtask",
        error.statusCode || 400
      );
    }
  },

  async addTiming(req, res) {
    try {
      const { id } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError("Forbidden: You do not have access to this task", 403);
      }

      const data = await parseZodSchema(createManualTimingSchema, req.body);
      // Non-admin/non-lead can only log time for themselves
      if (!access.isLead && data.employee_id && String(data.employee_id) !== String(access.employeeId)) {
        return res.sendError("Forbidden: You can only log time for yourself", 403);
      }

      const timing = await taskService.addManualTiming(id, data, req.user);
      return res.sendSuccess(timing, "Time entry logged successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to log time entry",
        error.statusCode || 400
      );
    }
  },

  async getTimings(req, res) {
    try {
      const { id } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.allowed) {
        return res.sendError("Forbidden: You do not have access to this task", 403);
      }

      const timings = await taskService.getTimings(id);
      return res.sendSuccess(timings, "Task timings fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch task timings",
        error.statusCode || 400
      );
    }
  },

  async addDependency(req, res) {
    try {
      const { id } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.isLead) {
        return res.sendError(
          "Forbidden: Only Admins or Project Leads can manage task dependencies",
          403
        );
      }

      const { depends_on_task_id } = await parseZodSchema(
        createDependencySchema,
        req.body
      );
      const dependency = await taskService.addDependency(id, depends_on_task_id);
      return res.sendSuccess(dependency, "Task dependency added successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to add task dependency",
        error.statusCode || 400
      );
    }
  },

  async removeDependency(req, res) {
    try {
      const { id, dependsOnTaskId } = req.params;
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.isLead) {
        return res.sendError(
          "Forbidden: Only Admins or Project Leads can manage task dependencies",
          403
        );
      }

      const result = await taskService.removeDependency(id, dependsOnTaskId);
      return res.sendSuccess(result, "Task dependency removed successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to remove task dependency",
        error.statusCode || 400
      );
    }
  },

  async deleteAttachment(req, res) {
    try {
      const { id } = req.params;
      const keyOrUrl = req.body?.key || req.body?.url || req.query?.key;
      if (!keyOrUrl) {
        return res.sendError("Attachment key or url is required", 400);
      }
      const task = await taskService.getById(id);
      const access = await canAccessTask(task, req.user);
      if (!access.isLead) {
        return res.sendError(
          "Forbidden: Only Admins or Project Leads can delete task attachments",
          403
        );
      }

      const updated = await taskService.deleteAttachment(id, keyOrUrl, req.user);
      return res.sendSuccess(updated, "Attachment deleted successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete attachment",
        error.statusCode || 400
      );
    }
  },

  async delete(req, res) {
    try {
      const { id } = req.params;
      const result = await taskService.delete(id, req.user);
      return res.sendSuccess(result, "Task deleted successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete task",
        error.statusCode || 400
      );
    }
  },

  async restore(req, res) {
    try {
      const { id } = req.params;
      const result = await taskService.restore(id, req.user);
      return res.sendSuccess(result, "Task restored successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to restore task",
        error.statusCode || 400
      );
    }
  },

  async getByProject(req, res) {
    try {
      const { project_id } = req.params;
      let tasks = await taskService.getByProject(project_id);

      if (!isAdminRole(req.user?.role)) {
        const employeeId = await resolveEmployeeId(req.user);
        if (!employeeId) {
          return res.sendError("Employee record not found", 404);
        }
        const isLead = await isProjectLeadForProject(project_id, employeeId);
        if (!isLead) {
          tasks = tasks.filter((t) => isAssignedToEmployee(t, employeeId));
        }
      }

      return res.sendSuccess(tasks, "Project tasks fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch project tasks",
        error.statusCode || 500
      );
    }
  },

  async getByEmployee(req, res) {
    try {
      const employee_email = req.user?.email;
      const tasks = await taskService.getByEmployee(employee_email);
      return res.sendSuccess(tasks, "Employee tasks fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch employee tasks",
        error.statusCode || 500
      );
    }
  },
};

export default taskController;
