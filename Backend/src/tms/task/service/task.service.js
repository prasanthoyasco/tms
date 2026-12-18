import { Op, fn, col } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { sequelize } from "../../../db/index.js";
import { s3Client } from "../../../config/spaces.js";
import Task from "../models/task.models.js";
import Project from "../../project/models/project.models.js";
import Employee from "../../employee/models/employee.model.js";
import Tasktiming from "../models/tasktiming.models.js";
import TaskAssignee from "../models/taskAssignee.model.js";
import TaskSubtask from "../models/taskSubtask.model.js";
import TaskDependency from "../models/taskDependency.model.js";
import "../models/index.js";
import env from "../../../config/env.js";
import AppError from "../../../utils/AppError.js";
import { parsePaginationAndSort } from "../../../utils/pagination.js";
import notificationOutboxService from "../../notification/service/notificationOutbox.service.js";
import { computeNextRunAt } from "./recurringTask.service.js";
import eventBus from "../../events/eventBus.service.js";
import activityLogService from "../../activity/activityLog.service.js";

const TASK_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "title",
  "status",
  "priority",
  "due_date_and_time",
  "total_hours",
  "estimated_hours",
];

// MySQL TIME max is 838:59:59 (3,020,399 seconds)
const MAX_MYSQL_TIME_SECONDS = 838 * 3600 + 59 * 60 + 59;

function normalizeAssigneeIds(input) {
  if (!input) return [];
  const rawArr = Array.isArray(input) ? input : [input];
  const ids = [];
  for (const item of rawArr) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.startsWith("[")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            ids.push(...parsed.map(String));
            continue;
          }
        } catch {
          // ignore
        }
      }
      if (trimmed) ids.push(trimmed);
    } else if (item != null) {
      ids.push(String(item));
    }
  }
  return [...new Set(ids)];
}

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject(val) {
  if (!val) return null;
  if (typeof val === "object") return val;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return null;
    }
  }
  return null;
}

function formatSubtask(st) {
  const plain = typeof st?.get === "function" ? st.get({ plain: true }) : { ...st };
  const completed = Boolean(plain.is_completed);
  return {
    ...plain,
    is_completed: completed,
    completed,
  };
}

function formatTask(taskRecord) {
  const plain =
    typeof taskRecord?.get === "function"
      ? taskRecord.get({ plain: true })
      : { ...taskRecord };

  const assignees = Array.isArray(plain.assignees) ? plain.assignees : [];
  const assigneeIds =
    assignees.length > 0
      ? assignees.map((a) => a.id)
      : normalizeAssigneeIds(plain.assigned_to);

  const subtasks = Array.isArray(plain.subtasks)
    ? [...plain.subtasks]
        .sort(
          (a, b) =>
            (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
            new Date(a.createdAt || 0).getTime() -
              new Date(b.createdAt || 0).getTime()
        )
        .map(formatSubtask)
    : [];

  const dependencies = Array.isArray(plain.dependencies)
    ? plain.dependencies.map((d) => ({
        id: d.id,
        task_id: d.task_id,
        depends_on_task_id: d.depends_on_task_id,
        prerequisite: d.prerequisite || null,
      }))
    : [];

  const estimatedHours =
    plain.estimated_hours !== undefined && plain.estimated_hours !== null
      ? Number(plain.estimated_hours)
      : null;

  return {
    ...plain,
    assignees,
    assignee: assignees[0] || null,
    assigned_to: assigneeIds,
    tags: parseJsonArray(plain.tags),
    attachments: parseJsonArray(plain.attachments),
    estimated_hours: estimatedHours,
    estimatedTime: estimatedHours ?? undefined,
    subtasks,
    dependencies,
    recurrence_rule: parseJsonObject(plain.recurrence_rule),
  };
}

function secondsToHHMMSS(totalSeconds) {
  totalSeconds = Math.max(0, Math.min(MAX_MYSQL_TIME_SECONDS, Math.round(totalSeconds)));
  const hh = Math.floor(totalSeconds / 3600);
  const mm = Math.floor((totalSeconds % 3600) / 60);
  const ss = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
}

function hoursFloatToHHMMSS(hoursFloat) {
  const totalSeconds = Math.round((Number(hoursFloat) || 0) * 3600);
  return secondsToHHMMSS(totalSeconds);
}

async function resolveActorEmployeeId(user, fallbackEmployeeIds = [], transaction = undefined) {
  if (user?.employee_id) return user.employee_id;
  if (user?.email) {
    const emp = await Employee.findOne({
      where: { email: user.email },
      attributes: ["id"],
      transaction,
    });
    if (emp?.id) return emp.id;
  }
  return fallbackEmployeeIds?.[0] || null;
}

export async function updateProjectTimeTaken(project_id, transaction = undefined) {
  try {
    const result = await Task.findAll({
      where: {
        project_id,
        is_active: true,
      },
      attributes: [[fn("SUM", col("total_hours")), "sum_hours"]],
      raw: true,
      transaction,
    });

    const totalHours = Math.round((Number(result?.[0]?.sum_hours) || 0) * 1000) / 1000;
    const totalTime = totalHours > 0 ? hoursFloatToHHMMSS(totalHours) : null;

    await Project.update(
      {
        total_hours: totalHours,
        timetaken: totalTime,
      },
      { where: { id: project_id }, transaction }
    );
  } catch (err) {
    console.error("Failed to update project time totals:", err.message);
  }
}

async function recalculateTaskHours(task, transaction) {
  const timings = await Tasktiming.findAll({
    where: { task_id: task.id, is_active: true },
    attributes: ["duration_hours"],
    raw: true,
    transaction,
  });

  const total =
    Math.round(
      timings.reduce((sum, t) => sum + (Number(t.duration_hours) || 0), 0) * 1000
    ) / 1000;
  const timetakenStr = hoursFloatToHHMMSS(total);

  await task.update(
    {
      total_hours: total,
      timetaken: timetakenStr,
    },
    { transaction }
  );

  return total;
}

async function detectCycle(taskId, dependsOnTaskId, transaction = undefined) {
  if (String(taskId) === String(dependsOnTaskId)) return true;

  const visited = new Set([String(taskId)]);
  const queue = [String(dependsOnTaskId)];

  while (queue.length > 0) {
    const current = queue.shift();
    if (String(current) === String(taskId)) return true;
    if (visited.has(String(current))) continue;
    visited.add(String(current));

    const deps = await TaskDependency.findAll({
      where: { task_id: current },
      attributes: ["depends_on_task_id"],
      raw: true,
      transaction,
    });

    for (const d of deps) {
      if (String(d.depends_on_task_id) === String(taskId)) return true;
      if (!visited.has(String(d.depends_on_task_id))) {
        queue.push(String(d.depends_on_task_id));
      }
    }
  }

  return false;
}

const taskInclude = [
  {
    model: Project,
    as: "project",
    attributes: ["id", "name", "status", "timetaken", "total_hours", "project_lead"],
  },
  {
    model: Employee,
    as: "assignees",
    attributes: ["id", "name", "email"],
    through: { attributes: [] },
  },
  {
    model: TaskSubtask,
    as: "subtasks",
    required: false,
  },
  {
    model: TaskDependency,
    as: "dependencies",
    required: false,
    include: [
      {
        model: Task,
        as: "prerequisite",
        attributes: ["id", "title", "status", "priority", "due_date_and_time"],
      },
    ],
  },
];

const taskService = {
  async create(data, user) {
    const required = ["title", "project_id", "assigned_to"];
    for (const f of required) {
      if (!data[f]) throw new AppError(`${f} is required`, 400);
    }

    const assigneeIds = normalizeAssigneeIds(data.assigned_to);
    if (assigneeIds.length === 0) {
      throw new AppError("At least one assignee is required", 400);
    }

    const { subtasks: initialSubtasks, depends_on: initialDeps, ...taskFields } = data;

    // Normalize recurrence_rule next_run_at if omitted
    if (taskFields.recurrence_rule && !taskFields.recurrence_rule.next_run_at) {
      taskFields.recurrence_rule = {
        ...taskFields.recurrence_rule,
        next_run_at: computeNextRunAt(new Date(), taskFields.recurrence_rule).toISOString(),
      };
    }

    const transaction = await sequelize.transaction();
    let task;
    let project;
    let employees;

    try {
      project = await Project.findByPk(data.project_id, { transaction });
      if (!project) throw new AppError("Invalid project", 400);

      employees = await Employee.findAll({
        where: { id: { [Op.in]: assigneeIds } },
        transaction,
      });
      if (employees.length !== assigneeIds.length) {
        throw new AppError("One or more invalid employee IDs", 400);
      }

      const payload = {
        id: uuidv4(),
        ...taskFields,
        assigned_to: assigneeIds[0],
        status: "Not Started",
        total_hours: 0,
        tags: Array.isArray(taskFields.tags) ? taskFields.tags : [],
        created_by: user?.id || null,
        created_by_name: user?.username || null,
        created_by_email: user?.email || null,
      };

      task = await Task.create(payload, { transaction });

      await TaskAssignee.bulkCreate(
        assigneeIds.map((employee_id) => ({
          id: uuidv4(),
          task_id: task.id,
          employee_id,
        })),
        { transaction }
      );

      if (Array.isArray(initialSubtasks) && initialSubtasks.length > 0) {
        await TaskSubtask.bulkCreate(
          initialSubtasks.map((st, idx) => ({
            id: uuidv4(),
            task_id: task.id,
            title: st.title,
            is_completed: Boolean(st.is_completed),
            sort_order: st.sort_order ?? idx,
            completed_by: st.is_completed ? user?.id || null : null,
            completed_at: st.is_completed ? new Date() : null,
          })),
          { transaction }
        );
      }

      if (Array.isArray(initialDeps) && initialDeps.length > 0) {
        const uniqueDeps = [...new Set(initialDeps)].filter((d) => d !== task.id);
        if (uniqueDeps.length > 0) {
          const found = await Task.findAll({
            where: { id: { [Op.in]: uniqueDeps } },
            attributes: ["id"],
            transaction,
          });
          if (found.length !== uniqueDeps.length) {
            throw new AppError("One or more prerequisite task IDs are invalid", 400);
          }
          await TaskDependency.bulkCreate(
            uniqueDeps.map((depends_on_task_id) => ({
              id: uuidv4(),
              task_id: task.id,
              depends_on_task_id,
            })),
            { transaction }
          );
        }
      }

      await updateProjectTimeTaken(data.project_id, transaction);

      await activityLogService.record({
        entity_type: "task",
        entity_id: task.id,
        action: "created",
        actor: user,
        changes: {
          title: task.title,
          status: task.status,
          priority: task.priority,
          assigned_to: assigneeIds,
          due_date_and_time: task.due_date_and_time,
        },
        transaction,
      });

      const clientUrl = env.CLIENT_URL;
      const actor = user
        ? { id: user.id, username: user.username, email: user.email }
        : null;

      for (const emp of employees) {
        if (emp.email) {
          const html = `
            <div style="font-family: Arial, Helvetica, sans-serif; max-width:600px;">
              <h3>New Task Assigned</h3>
              <p>Hi ${emp.name || ""},</p>
              <p>A new task has been assigned to you:</p>
              <ul>
                <li><strong>Title:</strong> ${task.title}</li>
                <li><strong>Project:</strong> ${project.name}</li>
                <li><strong>Priority:</strong> ${task.priority || "N/A"}</li>
                <li><strong>Due:</strong> ${task.due_date_and_time || "Not set"}</li>
              </ul>
              <p><a href="${clientUrl}/projects/${project.id}/tasks/${task.id}">Open Task</a></p>
              <p>Regards,<br/>${env.APP_NAME}</p>
            </div>
          `;
          await notificationOutboxService.enqueueEmail(
            {
              to: emp.email,
              subject: `New Task Assigned: ${task.title}`,
              html,
              type: "TASK_ASSIGNED_EMAIL",
            },
            { transaction }
          );
        }

        await notificationOutboxService.enqueuePush(
          "TASK_CREATED",
          {
            taskId: task.id,
            employeeId: emp.id,
            projectId: project.id,
            actor,
          },
          { transaction }
        );
      }

      await notificationOutboxService.enqueuePush(
        "NOTIFY_SUPER_ADMINS",
        {
          taskId: task.id,
          projectId: project.id,
          eventType: "TASK_CREATED",
          details: {
            assigned_to: employees.map((e) => e.name).join(", "),
            created_by: user?.username || "System",
            priority: task.priority,
          },
        },
        { transaction }
      );

      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }

    setImmediate(() => {
      notificationOutboxService.processPending().catch(() => {});
      eventBus.broadcast("task:updated", {
        action: "created",
        taskId: task.id,
        projectId: task.project_id,
      });
    });

    return task;
  },

  async getAll(options = {}) {
    const {
      search = "",
      status,
      priority,
      project_id,
      assigned_to,
      lead_project_ids,
      is_active,
    } = options;

    const { page, limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: TASK_SORT_FIELDS,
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
    if (priority) where.priority = priority;
    if (project_id) where.project_id = project_id;

    if (assigned_to) {
      const assignedRows = await TaskAssignee.findAll({
        where: { employee_id: assigned_to },
        attributes: ["task_id"],
        raw: true,
      });
      const taskIds = assignedRows.map((r) => r.task_id);
      const scopeFilter = [{ assigned_to }];
      if (taskIds.length > 0) {
        scopeFilter.push({ id: { [Op.in]: taskIds } });
      }
      if (Array.isArray(lead_project_ids) && lead_project_ids.length > 0) {
        scopeFilter.push({ project_id: { [Op.in]: lead_project_ids } });
      }
      andConditions.push({ [Op.or]: scopeFilter });
    }

    if (search) {
      andConditions.push({
        [Op.or]: [
          { title: { [Op.like]: `%${search}%` } },
          { description: { [Op.like]: `%${search}%` } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where[Op.and] = andConditions;
    }

    const { count, rows } = await Task.findAndCountAll({
      where,
      limit,
      offset,
      distinct: true,
      order: [[sort_by, sort_order]],
      include: taskInclude,
    });

    return {
      total: count,
      currentPage: page,
      totalPages: Math.ceil(count / limit),
      data: rows.map(formatTask),
    };
  },

  async getById(id) {
    const task = await Task.findByPk(id, {
      include: taskInclude,
    });

    if (!task) throw new AppError("Task not found", 404);
    return formatTask(task);
  },

  async update(id, data, user) {
    const transaction = await sequelize.transaction();
    let updatedTask;
    let oldStatus;
    let oldProjectId;
    let addedEmployees = [];
    let allAssigneeEmployees = [];
    let newStatus;

    try {
      const task = await Task.findByPk(id, {
        include: [
          {
            model: Employee,
            as: "assignees",
            attributes: ["id", "name", "email"],
            through: { attributes: [] },
          },
        ],
        transaction,
      });
      if (!task) throw new AppError("Task not found", 404);

      oldProjectId = task.project_id;
      oldStatus = task.status;

      const existingAssigneeIds =
        task.assignees?.length > 0
          ? task.assignees.map((a) => String(a.id))
          : normalizeAssigneeIds(task.assigned_to);

      if (data.project_id && data.project_id !== task.project_id) {
        const project = await Project.findByPk(data.project_id, { transaction });
        if (!project) throw new AppError("Invalid project", 400);
      }

      newStatus = data.status ?? task.status;

      // 4.4 Enforce prerequisites before starting or completing a dependent task
      if (
        newStatus !== oldStatus &&
        (newStatus === "In Progress" || newStatus === "Completed")
      ) {
        const deps = await TaskDependency.findAll({
          where: { task_id: id },
          include: [
            {
              model: Task,
              as: "prerequisite",
              attributes: ["id", "title", "status"],
            },
          ],
          transaction,
        });

        const incomplete = deps.filter(
          (d) => d.prerequisite && d.prerequisite.status !== "Completed"
        );
        if (incomplete.length > 0) {
          const names = incomplete.map((d) => d.prerequisite.title).join(", ");
          throw new AppError(
            `Cannot move task to "${newStatus}" until prerequisite tasks are completed: ${names}`,
            409
          );
        }
      }

      const updatePayload = {
        ...data,
        updated_by: user?.id || null,
        updated_by_name: user?.username || null,
        updated_by_email: user?.email || null,
      };

      if (updatePayload.recurrence_rule && !updatePayload.recurrence_rule.next_run_at) {
        updatePayload.recurrence_rule = {
          ...updatePayload.recurrence_rule,
          next_run_at: computeNextRunAt(
            new Date(),
            updatePayload.recurrence_rule
          ).toISOString(),
        };
      }

      let nextAssigneeIds = existingAssigneeIds;
      if (typeof data.assigned_to !== "undefined") {
        nextAssigneeIds = normalizeAssigneeIds(data.assigned_to);
        if (nextAssigneeIds.length === 0) {
          throw new AppError("At least one assignee is required", 400);
        }

        const nextEmployees = await Employee.findAll({
          where: { id: { [Op.in]: nextAssigneeIds } },
          transaction,
        });
        if (nextEmployees.length !== nextAssigneeIds.length) {
          throw new AppError("One or more invalid employee IDs", 400);
        }

        await TaskAssignee.destroy({
          where: { task_id: id },
          transaction,
        });
        await TaskAssignee.bulkCreate(
          nextAssigneeIds.map((employee_id) => ({
            id: uuidv4(),
            task_id: id,
            employee_id,
          })),
          { transaction }
        );

        updatePayload.assigned_to = nextAssigneeIds[0];
        const existingSet = new Set(existingAssigneeIds);
        addedEmployees = nextEmployees.filter(
          (e) => !existingSet.has(String(e.id))
        );
        allAssigneeEmployees = nextEmployees;
      } else if (nextAssigneeIds.length > 0) {
        allAssigneeEmployees = await Employee.findAll({
          where: { id: { [Op.in]: nextAssigneeIds } },
          transaction,
        });
      }

      await task.update(updatePayload, { transaction });

      // 4.2 Per-employee time attribution on status transitions
      const actorEmployeeId = await resolveActorEmployeeId(
        user,
        nextAssigneeIds,
        transaction
      );

      if (newStatus === "In Progress" && oldStatus !== "In Progress") {
        const openTiming = await Tasktiming.findOne({
          where: { task_id: id, end_time: null, is_active: true },
          transaction,
        });

        if (!openTiming) {
          await Tasktiming.create(
            {
              id: uuidv4(),
              task_id: id,
              employee_id: actorEmployeeId,
              source: "auto",
              start_time: new Date(),
              end_time: null,
              duration_hours: null,
              is_active: true,
            },
            { transaction }
          );
        }
      }

      if (oldStatus === "In Progress" && newStatus !== "In Progress") {
        const openTiming = await Tasktiming.findOne({
          where: { task_id: id, end_time: null, is_active: true },
          order: [["createdAt", "DESC"]],
          transaction,
        });

        if (openTiming && openTiming.start_time) {
          const endTime = new Date();
          const startTime = new Date(openTiming.start_time);
          const diffMs = Math.max(0, endTime.getTime() - startTime.getTime());
          const duration_hours = Math.round((diffMs / 3_600_000) * 1000) / 1000;

          await openTiming.update(
            {
              end_time: endTime,
              duration_hours,
              employee_id: openTiming.employee_id || actorEmployeeId,
            },
            { transaction }
          );
        }
      }

      await recalculateTaskHours(task, transaction);

      await updateProjectTimeTaken(oldProjectId, transaction);
      if (data.project_id && data.project_id !== oldProjectId) {
        await updateProjectTimeTaken(data.project_id, transaction);
      }

      const auditDiff = {};
      if (data.status && data.status !== oldStatus) {
        auditDiff.status = { before: oldStatus, after: data.status };
      }
      if (typeof data.assigned_to !== "undefined") {
        auditDiff.assigned_to = { before: existingAssigneeIds, after: nextAssigneeIds };
      }
      if (data.due_date_and_time !== undefined) {
        auditDiff.due_date_and_time = { after: data.due_date_and_time };
      }
      if (data.priority !== undefined) {
        auditDiff.priority = { after: data.priority };
      }
      if (Object.keys(auditDiff).length > 0) {
        await activityLogService.record({
          entity_type: "task",
          entity_id: task.id,
          action:
            data.status && data.status !== oldStatus ? "status_changed" : "updated",
          actor: user,
          changes: auditDiff,
          transaction,
        });
      }

      const project = await Project.findByPk(task.project_id, { transaction });
      const actor = user
        ? { id: user.id, username: user.username, email: user.email }
        : null;

      for (const newEmp of addedEmployees) {
        if (newEmp.email) {
          const html = `
            <div style="font-family: Arial, Helvetica, sans-serif; max-width:600px;">
              <h3>Task Re-assigned to You</h3>
              <p>Hi ${newEmp.name || ""},</p>
              <p>The following task has been assigned to you:</p>
              <ul>
                <li><strong>Title:</strong> ${task.title}</li>
                <li><strong>Project:</strong> ${project?.name || "N/A"}</li>
              </ul>
              <p><a href="${env.CLIENT_URL}/projects/${project?.id}/tasks/${task.id}">Open Task</a></p>
              <p>Regards,<br/>${env.APP_NAME}</p>
            </div>
          `;
          await notificationOutboxService.enqueueEmail(
            {
              to: newEmp.email,
              subject: `Task Assigned: ${task.title}`,
              html,
              type: "TASK_REASSIGNED_EMAIL",
            },
            { transaction }
          );
        }

        if (project) {
          await notificationOutboxService.enqueuePush(
            "TASK_CREATED",
            {
              taskId: task.id,
              employeeId: newEmp.id,
              projectId: project.id,
              actor,
            },
            { transaction }
          );
        }
      }

      if (data.status && data.status !== oldStatus && project) {
        for (const emp of allAssigneeEmployees) {
          await notificationOutboxService.enqueuePush(
            "TASK_STATUS_UPDATED",
            {
              taskId: task.id,
              employeeId: emp.id,
              projectId: project.id,
              actor,
              oldStatus,
              newStatus: data.status,
            },
            { transaction }
          );
        }

        await notificationOutboxService.enqueuePush(
          "NOTIFY_SUPER_ADMINS",
          {
            taskId: task.id,
            projectId: project.id,
            eventType: "TASK_STATUS_UPDATED",
            details: {
              old_status: oldStatus,
              new_status: data.status,
              updated_by: user?.username || "System",
              assignee: allAssigneeEmployees.map((e) => e.name).join(", "),
            },
          },
          { transaction }
        );
      }

      updatedTask = task;
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }

    setImmediate(() => {
      notificationOutboxService.processPending().catch(() => {});
      eventBus.broadcast("task:updated", {
        action: "updated",
        taskId: updatedTask.id,
        projectId: updatedTask.project_id,
        status: updatedTask.status,
      });
    });

    return updatedTask;
  },

  // ===== 4.1 Subtask CRUD =====
  async createSubtask(taskId, data, user) {
    const task = await Task.findByPk(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const existingCount = await TaskSubtask.count({ where: { task_id: taskId } });
    const isCompleted = Boolean(data.is_completed);

    const subtask = await TaskSubtask.create({
      id: uuidv4(),
      task_id: taskId,
      title: data.title,
      is_completed: isCompleted,
      sort_order: data.sort_order ?? existingCount,
      completed_by: isCompleted ? user?.id || null : null,
      completed_at: isCompleted ? new Date() : null,
    });

    return formatSubtask(subtask);
  },

  async updateSubtask(taskId, subtaskId, data, user) {
    const subtask = await TaskSubtask.findOne({
      where: { id: subtaskId, task_id: taskId },
    });
    if (!subtask) throw new AppError("Subtask not found", 404);

    const nextPayload = {};
    if (data.title !== undefined) nextPayload.title = data.title;
    if (data.sort_order !== undefined) nextPayload.sort_order = data.sort_order;

    const completedFlag =
      data.is_completed !== undefined
        ? Boolean(data.is_completed)
        : data.completed !== undefined
        ? Boolean(data.completed)
        : undefined;

    if (completedFlag !== undefined) {
      nextPayload.is_completed = completedFlag;
      nextPayload.completed_by = completedFlag ? user?.id || null : null;
      nextPayload.completed_at = completedFlag ? new Date() : null;
    }

    await subtask.update(nextPayload);
    return formatSubtask(subtask);
  },

  async deleteSubtask(taskId, subtaskId) {
    const subtask = await TaskSubtask.findOne({
      where: { id: subtaskId, task_id: taskId },
    });
    if (!subtask) throw new AppError("Subtask not found", 404);

    await subtask.destroy();
    return { message: "Subtask deleted successfully" };
  },

  // ===== 4.2 Manual Time Logging =====
  async addManualTiming(taskId, data, user) {
    const transaction = await sequelize.transaction();
    try {
      const task = await Task.findByPk(taskId, {
        include: [
          {
            model: Employee,
            as: "assignees",
            attributes: ["id"],
            through: { attributes: [] },
          },
        ],
        transaction,
      });
      if (!task) throw new AppError("Task not found", 404);

      const assigneeIds =
        task.assignees?.length > 0
          ? task.assignees.map((a) => String(a.id))
          : normalizeAssigneeIds(task.assigned_to);

      let employeeId = data.employee_id || null;
      if (employeeId) {
        const emp = await Employee.findByPk(employeeId, { transaction });
        if (!emp) throw new AppError("Invalid employee ID", 400);
      } else {
        employeeId = await resolveActorEmployeeId(user, assigneeIds, transaction);
      }

      let startTime = data.start_time ? new Date(data.start_time) : null;
      let endTime = data.end_time ? new Date(data.end_time) : null;
      let durationHours = data.duration_hours;

      if (durationHours === undefined && startTime && endTime) {
        const diffMs = endTime.getTime() - startTime.getTime();
        if (diffMs <= 0) {
          throw new AppError("end_time must be after start_time", 400);
        }
        durationHours = Math.round((diffMs / 3_600_000) * 1000) / 1000;
      } else if (durationHours !== undefined) {
        durationHours = Math.round(Number(durationHours) * 1000) / 1000;
        if (!endTime) endTime = new Date();
        if (!startTime) {
          startTime = new Date(endTime.getTime() - durationHours * 3_600_000);
        }
      }

      const timing = await Tasktiming.create(
        {
          id: uuidv4(),
          task_id: taskId,
          employee_id: employeeId,
          source: "manual",
          start_time: startTime,
          end_time: endTime,
          duration_hours: durationHours,
          notes: data.notes || null,
          is_active: true,
        },
        { transaction }
      );

      await recalculateTaskHours(task, transaction);
      await updateProjectTimeTaken(task.project_id, transaction);

      await transaction.commit();
      return timing;
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  async getTimings(taskId) {
    const task = await Task.findByPk(taskId, { attributes: ["id"] });
    if (!task) throw new AppError("Task not found", 404);

    return Tasktiming.findAll({
      where: { task_id: taskId, is_active: true },
      include: [
        {
          model: Employee,
          as: "employee",
          attributes: ["id", "name", "email"],
          required: false,
        },
      ],
      order: [["createdAt", "DESC"]],
    });
  },

  // ===== 4.4 Task Dependencies =====
  async addDependency(taskId, dependsOnTaskId) {
    if (String(taskId) === String(dependsOnTaskId)) {
      throw new AppError("A task cannot depend on itself", 400);
    }

    const [task, prereq] = await Promise.all([
      Task.findByPk(taskId, { attributes: ["id", "title"] }),
      Task.findByPk(dependsOnTaskId, { attributes: ["id", "title", "status"] }),
    ]);

    if (!task) throw new AppError("Task not found", 404);
    if (!prereq) throw new AppError("Prerequisite task not found", 404);

    const existing = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId },
    });
    if (existing) {
      throw new AppError("Dependency already exists", 409);
    }

    const createsCycle = await detectCycle(taskId, dependsOnTaskId);
    if (createsCycle) {
      throw new AppError("Circular task dependency detected", 400);
    }

    const dep = await TaskDependency.create({
      id: uuidv4(),
      task_id: taskId,
      depends_on_task_id: dependsOnTaskId,
    });

    return {
      id: dep.id,
      task_id: dep.task_id,
      depends_on_task_id: dep.depends_on_task_id,
      prerequisite: prereq,
    };
  },

  async removeDependency(taskId, dependsOnTaskId) {
    const deleted = await TaskDependency.destroy({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId },
    });
    if (!deleted) throw new AppError("Dependency not found", 404);
    return { message: "Dependency removed successfully" };
  },

  async deleteAttachment(taskId, keyOrUrl, user) {
    const task = await Task.findByPk(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const existing = parseJsonArray(task.attachments);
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
        console.error("Failed to delete object from Spaces:", err?.message);
      }
    }

    await task.update({
      attachments: remaining,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    return this.getById(taskId);
  },

  async delete(id, user, hardDelete = false) {
    const task = await Task.findByPk(id);
    if (!task) throw new AppError("Task not found", 404);

    const projectId = task.project_id;

    if (hardDelete) {
      await task.destroy();
    } else {
      await task.update({
        is_active: false,
        deleted_by: user?.id || null,
        deleted_by_name: user?.username || null,
        deleted_by_email: user?.email || null,
      });
    }

    await updateProjectTimeTaken(projectId);

    return {
      message: hardDelete
        ? "Task permanently deleted"
        : "Task deactivated successfully",
    };
  },

  async restore(id, user) {
    const task = await Task.findByPk(id);
    if (!task) throw new AppError("Task not found", 404);

    await task.update({
      is_active: true,
      updated_by: user?.id || null,
      updated_by_name: user?.username || null,
      updated_by_email: user?.email || null,
    });

    await updateProjectTimeTaken(task.project_id);

    return { message: "Task restored successfully" };
  },

  async getByProject(project_id, options = {}) {
    const { limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: TASK_SORT_FIELDS,
        defaultSortBy: "createdAt",
        defaultSortOrder: "DESC",
        defaultLimit: 100,
        maxLimit: 100,
      }
    );

    const rows = await Task.findAll({
      where: { project_id },
      limit,
      offset,
      order: [[sort_by, sort_order]],
      include: taskInclude,
    });

    return rows.map(formatTask);
  },

  async getByEmployee(employee_email, options = {}) {
    const employee = await Employee.findOne({
      where: { email: employee_email },
    });
    if (!employee) throw new AppError("Invalid employee", 404);

    const { limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: TASK_SORT_FIELDS,
        defaultSortBy: "createdAt",
        defaultSortOrder: "DESC",
        defaultLimit: 100,
        maxLimit: 100,
      }
    );

    const assignedRows = await TaskAssignee.findAll({
      where: { employee_id: employee.id },
      attributes: ["task_id"],
      raw: true,
    });
    const taskIds = assignedRows.map((r) => r.task_id);
    const orFilters = [{ assigned_to: employee.id }];
    if (taskIds.length > 0) {
      orFilters.push({ id: { [Op.in]: taskIds } });
    }

    const rows = await Task.findAll({
      where: { [Op.or]: orFilters },
      limit,
      offset,
      order: [[sort_by, sort_order]],
      include: taskInclude,
    });

    return rows.map(formatTask);
  },
};

export default taskService;
