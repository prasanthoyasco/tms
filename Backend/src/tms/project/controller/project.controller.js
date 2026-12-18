import projectService from "../service/project.service.js";
import Employee from "../../employee/models/employee.model.js";
import parseZodSchema from "../../../utils/zodPharser.js";
import {
  createProjectSchema,
  updateProjectSchema,
} from "../dto/project.dto.js";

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

function isMemberOrLead(project, employeeId) {
  if (!project || !employeeId) return false;
  if (String(project.project_lead) === String(employeeId)) return true;
  if (
    Array.isArray(project.members) &&
    project.members.some((m) => String(m.id) === String(employeeId))
  ) {
    return true;
  }
  if (
    Array.isArray(project.team_members) &&
    project.team_members.map(String).includes(String(employeeId))
  ) {
    return true;
  }
  return false;
}

const projectController = {
  async create(req, res) {
    try {
      const projectData = await parseZodSchema(createProjectSchema, req.body);

      if (req.file) {
        projectData.attachments = [
          {
            name: req.file.originalname,
            url: req.file.location,
            type: req.file.mimetype,
            key: req.file.key,
          },
        ];
      }

      projectData.created_by = req.user?.id;
      projectData.created_by_name = req.user?.username;
      projectData.created_by_email = req.user?.email;

      const project = await projectService.create(projectData, req.user);
      return res.sendSuccess(project, "Project created successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to create project",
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
          return res.sendSuccess(
            { total: 0, currentPage: 1, totalPages: 0, data: [] },
            "Projects fetched successfully"
          );
        }
        query.scoped_employee_id = employeeId;
      }

      const projects = await projectService.getAll(query);
      return res.sendSuccess(projects, "Projects fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch projects",
        error.statusCode || 500
      );
    }
  },

  async getById(req, res) {
    try {
      const { id } = req.params;
      const project = await projectService.getById(id);

      if (!isAdminRole(req.user?.role)) {
        const employeeId = await resolveEmployeeId(req.user);
        if (!employeeId || !isMemberOrLead(project, employeeId)) {
          return res.sendError(
            "Forbidden: You do not have access to this project",
            403
          );
        }
      }

      return res.sendSuccess(project, "Project fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch project",
        error.statusCode || 500
      );
    }
  },

  async update(req, res) {
    try {
      const { id } = req.params;
      const data = await parseZodSchema(updateProjectSchema, req.body);

      if (req.file) {
        const existingProject = await projectService.getById(id);
        const existingAttachments = existingProject.attachments || [];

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

      const updatedProject = await projectService.update(id, data, req.user);
      return res.sendSuccess(updatedProject, "Project updated successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to update project",
        error.statusCode || 400
      );
    }
  },

  async delete(req, res) {
    try {
      const { id } = req.params;
      const result = await projectService.delete(id, req.user);
      return res.sendSuccess(result, "Project deleted successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete project",
        error.statusCode || 400
      );
    }
  },

  async restore(req, res) {
    try {
      const { id } = req.params;
      const result = await projectService.restore(id, req.user);
      return res.sendSuccess(result, "Project restored successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to restore project",
        error.statusCode || 400
      );
    }
  },

  async timeReport(req, res) {
    try {
      const { id } = req.params;
      const { from, to } = req.query;

      if (from && isNaN(Date.parse(from))) {
        return res.sendError("Invalid 'from' date format. Use YYYY-MM-DD.", 400);
      }
      if (to && isNaN(Date.parse(to))) {
        return res.sendError("Invalid 'to' date format. Use YYYY-MM-DD.", 400);
      }

      if (!isAdminRole(req.user?.role)) {
        const employeeId = await resolveEmployeeId(req.user);
        const project = await projectService.getById(id);
        if (!employeeId || String(project.project_lead) !== String(employeeId)) {
          return res.sendError(
            "Forbidden: Only Admins or the Project Lead can view this project's time report",
            403
          );
        }
      }

      const report = await projectService.getProjectTimeReport({
        projectId: id,
        from,
        to,
      });

      return res.sendSuccess(report, "Project time report fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch project time report",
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
      const updated = await projectService.deleteAttachment(id, keyOrUrl, req.user);
      return res.sendSuccess(updated, "Project attachment deleted successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete project attachment",
        error.statusCode || 400
      );
    }
  },
};

export default projectController;
