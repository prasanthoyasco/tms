import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import Project from "../models/project.models.js";
import ProjectMember from "../models/projectMember.model.js";
import "../models/index.js";
import Employee from "../../employee/models/employee.model.js";
import Task from "../../task/models/task.models.js";
import { sequelize } from "../../../db/index.js";
import { s3Client } from "../../../config/spaces.js";
import env from "../../../config/env.js";
import AppError from "../../../utils/AppError.js";
import { parsePaginationAndSort } from "../../../utils/pagination.js";
import activityLogService from "../../activity/activityLog.service.js";

const PROJECT_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "status",
  "start_date",
  "end_date",
  "total_hours",
];

function parseMemberIds(input) {
  if (!input) return [];
  let arr = [];
  if (Array.isArray(input)) {
    arr = input;
  } else if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = input
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [...new Set(arr.map(String).filter(Boolean))];
}

function formatProject(projectRecord) {
  const plain =
    typeof projectRecord?.get === "function"
      ? projectRecord.get({ plain: true })
      : { ...projectRecord };

  const members = Array.isArray(plain.members) ? plain.members : [];
  const memberIds =
    members.length > 0
      ? members.map((m) => m.id)
      : parseMemberIds(plain.team_members);

  let attachments = plain.attachments;
  if (typeof attachments === "string") {
    try {
      attachments = JSON.parse(attachments);
    } catch {
      attachments = [];
    }
  }

  return {
    ...plain,
    members,
    team_members: memberIds,
    attachments: Array.isArray(attachments) ? attachments : [],
    total_hours: Number(plain.total_hours || 0),
  };
}

const projectService = {
  async create(data, user) {
    const required = ["name", "project_lead"];
    for (const f of required) {
      if (!data[f]) throw new AppError(`${f} is required`, 400);
    }

    const transaction = await sequelize.transaction();
    try {
      const lead = await Employee.findByPk(data.project_lead, { transaction });
      if (!lead) throw new AppError("Invalid project lead", 400);

      const memberIds = parseMemberIds(data.team_members);
      if (memberIds.length > 0) {
        const validMembers = await Employee.findAll({
          where: { id: { [Op.in]: memberIds } },
          attributes: ["id"],
          transaction,
        });
        if (validMembers.length !== memberIds.length) {
          throw new AppError("One or more invalid team member IDs", 400);
        }
      }

      const project = await Project.create(
        {
          id: uuidv4(),
          ...data,
          team_members: memberIds,
          total_hours: Number(data.total_hours || 0),
          created_by: user?.id || null,
          created_by_name: user?.username || null,
          created_by_email: user?.email || null,
        },
        { transaction }
      );

      if (memberIds.length > 0) {
        await ProjectMember.bulkCreate(
          memberIds.map((employee_id) => ({
            id: uuidv4(),
            project_id: project.id,
            employee_id,
          })),
          { transaction }
        );
      }

      await activityLogService.record({
        entity_type: "project",
        entity_id: project.id,
        action: "created",
        actor: user,
        changes: { name: project.name, project_lead: project.project_lead, team_members: memberIds },
        transaction,
      });

      await transaction.commit();
      return this.getById(project.id);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async getAll(options = {}) {
    const { search = "", status, is_active, scoped_employee_id } = options;

    const { page, limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: PROJECT_SORT_FIELDS,
        defaultSortBy: "createdAt",
        defaultSortOrder: "DESC",
        defaultLimit: 10,
        maxLimit: 100,
      }
    );

    const where = {};
    const andConditions = [];

    if (typeof is_active !== "undefined") {
      where.is_active = is_active === "false" ? false : Boolean(is_active);
    }
    if (status) where.status = status;

    if (scoped_employee_id) {
      const memberships = await ProjectMember.findAll({
        where: { employee_id: scoped_employee_id },
        attributes: ["project_id"],
        raw: true,
      });
      const memberProjectIds = memberships.map((m) => m.project_id);
      const scopeOr = [{ project_lead: scoped_employee_id }];
      if (memberProjectIds.length > 0) {
        scopeOr.push({ id: { [Op.in]: memberProjectIds } });
      }
      andConditions.push({ [Op.or]: scopeOr });
    }

    if (search) {
      andConditions.push({
        [Op.or]: [
          { name: { [Op.like]: `%${search}%` } },
          { description: { [Op.like]: `%${search}%` } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where[Op.and] = andConditions;
    }

    const { count, rows } = await Project.findAndCountAll({
      where,
      limit,
      offset,
      order: [[sort_by, sort_order]],
      distinct: true,
      include: [
        {
          model: Employee,
          as: "lead",
          attributes: ["id", "name", "email"],
        },
        {
          model: Employee,
          as: "members",
          attributes: ["id", "name", "email", "department", "position"],
          through: { attributes: [] },
          required: false,
        },
        {
          model: Task,
          as: "tasks",
          attributes: ["id", "status", "total_hours"],
        },
      ],
    });

    return {
      total: count,
      currentPage: page,
      totalPages: Math.ceil(count / limit),
      data: rows.map(formatProject),
    };
  },

  async getById(id) {
    const project = await Project.findByPk(id, {
      include: [
        {
          model: Employee,
          as: "lead",
          attributes: ["id", "name", "email"],
        },
        {
          model: Employee,
          as: "members",
          attributes: ["id", "name", "email", "department", "position"],
          through: { attributes: [] },
          required: false,
        },
      ],
    });

    if (!project) throw new AppError("Project not found", 404);
    return formatProject(project);
  },

  async update(id, data, user) {
    const transaction = await sequelize.transaction();
    try {
      const project = await Project.findByPk(id, { transaction });
      if (!project) throw new AppError("Project not found", 404);

      if (data.project_lead && data.project_lead !== project.project_lead) {
        const lead = await Employee.findByPk(data.project_lead, { transaction });
        if (!lead) throw new AppError("Invalid project lead", 400);
      }

      const updatePayload = {
        ...data,
        updated_by: user?.id || null,
        updated_by_name: user?.username || null,
        updated_by_email: user?.email || null,
      };

      if (typeof data.team_members !== "undefined") {
        const memberIds = parseMemberIds(data.team_members);
        if (memberIds.length > 0) {
          const validMembers = await Employee.findAll({
            where: { id: { [Op.in]: memberIds } },
            attributes: ["id"],
            transaction,
          });
          if (validMembers.length !== memberIds.length) {
            throw new AppError("One or more invalid team member IDs", 400);
          }
        }
        updatePayload.team_members = memberIds;

        await ProjectMember.destroy({ where: { project_id: id }, transaction });
        if (memberIds.length > 0) {
          await ProjectMember.bulkCreate(
            memberIds.map((employee_id) => ({
              id: uuidv4(),
              project_id: id,
              employee_id,
            })),
            { transaction }
          );
        }
      }

      await project.update(updatePayload, { transaction });

      await activityLogService.record({
        entity_type: "project",
        entity_id: project.id,
        action: "updated",
        actor: user,
        changes: {
          ...(data.name ? { name: data.name } : {}),
          ...(data.status ? { status: data.status } : {}),
          ...(data.project_lead ? { project_lead: data.project_lead } : {}),
          ...(data.team_members ? { team_members: updatePayload.team_members } : {}),
        },
        transaction,
      });

      await transaction.commit();

      return this.getById(id);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async delete(id, user, hardDelete = false) {
    const project = await Project.findByPk(id);
    if (!project) throw new AppError("Project not found", 404);

    if (hardDelete) {
      await project.destroy();
      return { message: "Project permanently deleted" };
    }

    await project.update({
      is_active: false,
      deleted_by: user?.id || null,
      deleted_by_name: user?.username || null,
      deleted_by_email: user?.email || null,
    });

    return { message: "Project deactivated successfully" };
  },

  async restore(id, user) {
    const project = await Project.findByPk(id);
    if (!project) throw new AppError("Project not found", 404);

    await project.update({
      is_active: true,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    return { message: "Project restored successfully" };
  },

  async deleteAttachment(projectId, keyOrUrl, user) {
    const project = await Project.findByPk(projectId);
    if (!project) throw new AppError("Project not found", 404);

    let existing = project.attachments;
    if (typeof existing === "string") {
      try {
        existing = JSON.parse(existing);
      } catch {
        existing = [];
      }
    }
    if (!Array.isArray(existing)) existing = [];

    const target = existing.find(
      (att) => att && (att.key === keyOrUrl || att.url === keyOrUrl)
    );
    if (!target) throw new AppError("Attachment not found", 404);

    const remaining = existing.filter((att) => att !== target);

    if (target.key && env.DO_SPACES_BUCKET) {
      try {
        await s3Client.send(
          new DeleteObjectCommand({
            Bucket: env.DO_SPACES_BUCKET,
            Key: target.key,
          })
        );
      } catch (err) {
        console.error("Failed to delete project object from Spaces:", err?.message);
      }
    }

    await project.update({
      attachments: remaining,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    return this.getById(projectId);
  },

  async getProjectTimeReport(options = {}) {
    const { projectId, from, to } = options;
    if (!projectId) throw new AppError("projectId is required", 400);

    const project = await this.getById(projectId);

    const fromDateObj = from ? new Date(from) : new Date("1970-01-01T00:00:00Z");
    const toDateObj = to ? new Date(to) : new Date("3000-01-01T23:59:59Z");

    const fromDateTime = new Date(
      Date.UTC(
        fromDateObj.getUTCFullYear(),
        fromDateObj.getUTCMonth(),
        fromDateObj.getUTCDate(),
        0,
        0,
        0
      )
    ).toISOString();

    const toDateTime = new Date(
      Date.UTC(
        toDateObj.getUTCFullYear(),
        toDateObj.getUTCMonth(),
        toDateObj.getUTCDate(),
        23,
        59,
        59
      )
    ).toISOString();

    // 4.2 Per-employee attribution: prefer tt.employee_id; fall back to task_assignees / task.assigned_to only for legacy rows where tt.employee_id IS NULL
    const perDateEmployeeSql = `
      SELECT
        COALESCE(tt.employee_id, ta.employee_id, t.assigned_to) AS employee_id,
        COALESCE(e.name, '') AS employee_name,
        DATE(tt.createdAt) AS work_date,
        COALESCE(SUM(tt.duration_hours), 0) AS total_hours
      FROM tasktimings tt
      JOIN task t ON tt.task_id = t.id
      LEFT JOIN task_assignees ta ON tt.employee_id IS NULL AND ta.task_id = t.id
      LEFT JOIN employees e ON COALESCE(tt.employee_id, ta.employee_id, t.assigned_to) = e.id
      WHERE t.project_id = :projectId
        AND tt.createdAt BETWEEN :fromDateTime AND :toDateTime
        AND tt.is_active = true
      GROUP BY COALESCE(tt.employee_id, ta.employee_id, t.assigned_to), e.name, DATE(tt.createdAt)
      ORDER BY DATE(tt.createdAt) ASC, e.name ASC
    `;

    const perDateEmployee = await sequelize.query(perDateEmployeeSql, {
      type: sequelize.QueryTypes.SELECT,
      replacements: { projectId, fromDateTime, toDateTime },
    });

    const perEmployeeTaskTotalsSql = `
      SELECT
        COALESCE(ta.employee_id, t.assigned_to) AS employee_id,
        COALESCE(e.name, '') AS employee_name,
        COALESCE(SUM(t.total_hours), 0) AS task_total_hours
      FROM task t
      LEFT JOIN task_assignees ta ON ta.task_id = t.id
      LEFT JOIN employees e ON COALESCE(ta.employee_id, t.assigned_to) = e.id
      WHERE t.project_id = :projectId
        AND t.is_active = true
        AND (
          (t.start_date IS NOT NULL AND DATE(t.start_date) BETWEEN DATE(:fromDateTime) AND DATE(:toDateTime))
          OR (t.start_date IS NULL)
        )
      GROUP BY COALESCE(ta.employee_id, t.assigned_to), e.name
      ORDER BY e.name ASC
    `;

    const perEmployeeTaskTotals = await sequelize.query(
      perEmployeeTaskTotalsSql,
      {
        type: sequelize.QueryTypes.SELECT,
        replacements: { projectId, fromDateTime, toDateTime },
      }
    );

    const totalFromTimings = perDateEmployee.reduce(
      (sum, r) => sum + Number(r.total_hours || 0),
      0
    );
    const totalFromTaskHours = perEmployeeTaskTotals.reduce(
      (sum, r) => sum + Number(r.task_total_hours || 0),
      0
    );

    const projectTotals = {
      total_from_timings: Number(totalFromTimings.toFixed(2)),
      total_from_task_hours: Number(totalFromTaskHours.toFixed(2)),
      grand_total: Number(totalFromTimings.toFixed(2)),
    };

    return {
      project,
      perDateEmployee,
      perEmployeeTaskTotals,
      projectTotals,
    };
  },
};

export default projectService;
