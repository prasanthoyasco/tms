import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { sequelize } from "../../../db/index.js";
import Task from "../models/task.models.js";
import TaskAssignee from "../models/taskAssignee.model.js";
import TaskSubtask from "../models/taskSubtask.model.js";
import logger from "../../../utils/logger.js";

let workerTimer = null;
let isRunning = false;

export function computeNextRunAt(fromDate, rule) {
  const base = fromDate ? new Date(fromDate) : new Date();
  const next = new Date(base.getTime());
  const interval = Math.max(1, Number(rule?.interval) || 1);

  switch (rule?.frequency) {
    case "daily":
      next.setUTCDate(next.getUTCDate() + interval);
      break;
    case "weekly":
      next.setUTCDate(next.getUTCDate() + interval * 7);
      break;
    case "monthly":
      next.setUTCMonth(next.getUTCMonth() + interval);
      break;
    default:
      next.setUTCDate(next.getUTCDate() + interval);
  }
  return next;
}

const recurringTaskService = {
  async processDueRecurringTasks(now = new Date()) {
    if (isRunning) return 0;
    isRunning = true;
    let spawned = 0;

    try {
      const candidates = await Task.findAll({
        where: {
          is_active: true,
          recurrence_rule: { [Op.ne]: null },
        },
        include: [
          { model: TaskAssignee, as: "taskAssignees" },
          { model: TaskSubtask, as: "subtasks" },
        ],
      });

      for (const template of candidates) {
        const rule =
          typeof template.recurrence_rule === "string"
            ? (() => {
                try {
                  return JSON.parse(template.recurrence_rule);
                } catch {
                  return null;
                }
              })()
            : template.recurrence_rule;

        if (!rule || rule.active === false || !rule.frequency) continue;
        if (!rule.next_run_at) continue;

        const nextRunAt = new Date(rule.next_run_at);
        if (Number.isNaN(nextRunAt.getTime()) || nextRunAt > now) continue;

        if (rule.end_date && new Date(rule.end_date) < now) {
          await template.update({
            recurrence_rule: { ...rule, active: false },
          });
          continue;
        }

        const transaction = await sequelize.transaction();
        try {
          // Shift due_date_and_time relative to recurrence interval if set
          let nextDue = null;
          if (template.due_date_and_time) {
            const diffMs =
              new Date(template.due_date_and_time).getTime() -
              new Date(template.createdAt).getTime();
            nextDue = new Date(now.getTime() + Math.max(0, diffMs));
          }

          const newTaskId = uuidv4();
          await Task.create(
            {
              id: newTaskId,
              title: template.title,
              description: template.description,
              notes: template.notes,
              priority: template.priority,
              status: "Not Started",
              project_id: template.project_id,
              assigned_to: template.assigned_to,
              estimated_hours: template.estimated_hours,
              tags: template.tags || [],
              due_date_and_time: nextDue,
              total_hours: 0,
              is_active: true,
              recurrence_parent_id: template.id,
              created_by: template.created_by,
              created_by_name: template.created_by_name || "Scheduler",
              created_by_email: template.created_by_email,
            },
            { transaction }
          );

          const assigneeIds = (template.taskAssignees || []).map(
            (a) => a.employee_id
          );
          if (assigneeIds.length > 0) {
            await TaskAssignee.bulkCreate(
              assigneeIds.map((employee_id) => ({
                id: uuidv4(),
                task_id: newTaskId,
                employee_id,
              })),
              { transaction }
            );
          }

          if (Array.isArray(template.subtasks) && template.subtasks.length > 0) {
            await TaskSubtask.bulkCreate(
              template.subtasks.map((st, idx) => ({
                id: uuidv4(),
                task_id: newTaskId,
                title: st.title,
                is_completed: false,
                sort_order: st.sort_order ?? idx,
              })),
              { transaction }
            );
          }

          const upcoming = computeNextRunAt(nextRunAt, rule);
          const stillActive =
            !rule.end_date || upcoming <= new Date(rule.end_date);

          await template.update(
            {
              recurrence_rule: {
                ...rule,
                next_run_at: upcoming.toISOString(),
                last_run_at: now.toISOString(),
                active: stillActive,
              },
            },
            { transaction }
          );

          await transaction.commit();
          spawned += 1;
        } catch (err) {
          await transaction.rollback();
          logger.error("Failed to spawn recurring task instance", {
            templateTaskId: template.id,
            message: err?.message,
          });
        }
      }
    } finally {
      isRunning = false;
    }

    return spawned;
  },

  startWorker(intervalMs = 60_000) {
    if (workerTimer) return;
    workerTimer = setInterval(() => {
      this.processDueRecurringTasks().catch((err) => {
        logger.error("Recurring task worker error", { message: err?.message });
      });
    }, intervalMs);
    if (typeof workerTimer.unref === "function") {
      workerTimer.unref();
    }
  },

  stopWorker() {
    if (workerTimer) {
      clearInterval(workerTimer);
      workerTimer = null;
    }
  },
};

export default recurringTaskService;
