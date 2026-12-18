import { Op } from "sequelize";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import Task from "../../task/models/task.models.js";
import Employee from "../../employee/models/employee.model.js";
import User from "../../../user/models/user.model.js";
import UserPreference from "../../../user/models/userPreference.model.js";
import Notification from "../models/notification.model.js";
import notificationOutboxService from "./notificationOutbox.service.js";
import eventBus from "../../events/eventBus.service.js";
import env from "../../../config/env.js";
import logger from "../../../utils/logger.js";

dayjs.extend(utc);
dayjs.extend(timezone);

let reminderTimer = null;
let isSweeping = false;

async function alreadyNotifiedToday(userId, type, taskId = null) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const where = {
    user_id: userId,
    type,
    createdAt: { [Op.gte]: startOfDay },
  };
  if (taskId) where.task_id = taskId;

  const existing = await Notification.findOne({ where, attributes: ["id"] });
  return Boolean(existing);
}

const reminderSchedulerService = {
  async runSweep(now = new Date()) {
    if (isSweeping) return { reminders: 0, digests: 0 };
    isSweeping = true;
    let reminders = 0;
    let digests = 0;

    try {
      const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      // 1) Upcoming due & overdue active tasks
      const dueTasks = await Task.findAll({
        where: {
          is_active: true,
          status: { [Op.notIn]: ["Completed", "Cancelled"] },
          due_date_and_time: {
            [Op.ne]: null,
            [Op.lte]: in24h,
          },
        },
        include: [
          {
            model: Employee,
            as: "assignees",
            attributes: ["id", "name", "email"],
            through: { attributes: [] },
          },
        ],
      });

      const emails = new Set();
      for (const t of dueTasks) {
        for (const a of t.assignees || []) {
          if (a.email) emails.add(a.email);
        }
      }

      const users =
        emails.size > 0
          ? await User.findAll({
              where: { email: { [Op.in]: Array.from(emails) }, is_active: true },
              attributes: ["id", "username", "email"],
            })
          : [];
      const userByEmail = new Map(users.map((u) => [u.email, u]));

      const prefsList =
        users.length > 0
          ? await UserPreference.findAll({
              where: { user_id: { [Op.in]: users.map((u) => u.id) } },
            })
          : [];
      const prefByUser = new Map(prefsList.map((p) => [p.user_id, p]));

      for (const task of dueTasks) {
        const isOverdue = new Date(task.due_date_and_time) < now;
        const notifType = isOverdue ? "TASK_OVERDUE" : "TASK_DUE_REMINDER";
        const title = isOverdue ? "Task Overdue" : "Task Due Soon";

        for (const assignee of task.assignees || []) {
          const user = userByEmail.get(assignee.email);
          if (!user) continue;

          const pref = prefByUser.get(user.id);
          if (pref && pref.task_notifications === false) continue;

          const dup = await alreadyNotifiedToday(user.id, notifType, task.id);
          if (dup) continue;

          const message = isOverdue
            ? `Task "${task.title}" is overdue (was due ${new Date(
                task.due_date_and_time
              ).toLocaleString()}).`
            : `Task "${task.title}" is due within 24 hours (${new Date(
                task.due_date_and_time
              ).toLocaleString()}).`;

          const notification = await Notification.create({
            user_id: user.id,
            user_email: user.email,
            type: notifType,
            title,
            message,
            task_id: task.id,
            project_id: task.project_id,
            metadata: { due_date: task.due_date_and_time, status: task.status },
            is_sent: true,
            sent_at: now,
          });

          eventBus.emitToUsers([user.id], "notification:created", {
            notification: notification.get({ plain: true }),
          });

          if (!pref || pref.email_notifications !== false) {
            await notificationOutboxService.enqueueEmail({
              to: user.email,
              subject: `${title}: ${task.title}`,
              html: `<p>Hi ${user.username},</p><p>${message}</p><p><a href="${env.CLIENT_URL}/tasks/${task.id}">Open Task</a></p>`,
              type: notifType,
            });
          }

          reminders += 1;
        }
      }

      // 2) Daily Digest sweep (fires when local hour matches 9 AM for morning or 18 PM for evening)
      const digestPrefs = await UserPreference.findAll({
        where: {
          daily_digest: { [Op.in]: ["morning", "evening"] },
          email_notifications: true,
        },
      });

      for (const pref of digestPrefs) {
        const tz = pref.timezone || "Asia/Kolkata";
        let localHour;
        try {
          localHour = dayjs(now).tz(tz).hour();
        } catch {
          localHour = dayjs(now).utc().hour();
        }

        const targetHour = pref.daily_digest === "morning" ? 9 : 18;
        if (localHour !== targetHour) continue;

        const dup = await alreadyNotifiedToday(pref.user_id, "DAILY_DIGEST");
        if (dup) continue;

        const user = await User.findByPk(pref.user_id, {
          attributes: ["id", "username", "email", "is_active"],
        });
        if (!user || !user.is_active) continue;

        const emp = await Employee.findOne({
          where: { email: user.email },
          attributes: ["id"],
        });
        if (!emp) continue;

        const openTasks = await Task.findAll({
          where: {
            is_active: true,
            status: { [Op.notIn]: ["Completed", "Cancelled"] },
            assigned_to: emp.id,
          },
          attributes: ["id", "title", "status", "priority", "due_date_and_time"],
          limit: 20,
        });

        const summaryHtml = openTasks.length
          ? `<ul>${openTasks
              .map(
                (t) =>
                  `<li><strong>${t.title}</strong> (${t.status}, ${t.priority || "Medium"})</li>`
              )
              .join("")}</ul>`
          : "<p>You have no open tasks right now. Great job!</p>";

        await Notification.create({
          user_id: user.id,
          user_email: user.email,
          type: "DAILY_DIGEST",
          title: "Daily Task Digest",
          message: `You have ${openTasks.length} open task(s) in your daily digest.`,
          metadata: { open_count: openTasks.length },
          is_sent: true,
          sent_at: now,
        });

        await notificationOutboxService.enqueueEmail({
          to: user.email,
          subject: `Your Daily Task Digest (${openTasks.length} open)`,
          html: `<div style="font-family:Arial,sans-serif"><h3>Daily Task Digest</h3><p>Hi ${user.username},</p>${summaryHtml}<p><a href="${env.CLIENT_URL}/tasks">Open Task Board</a></p></div>`,
          type: "DAILY_DIGEST",
        });

        digests += 1;
      }
    } catch (err) {
      logger.error("Reminder sweep failed", { message: err?.message });
    } finally {
      isSweeping = false;
    }

    return { reminders, digests };
  },

  startWorker(intervalMs = 15 * 60 * 1000) {
    if (reminderTimer) return;
    reminderTimer = setInterval(() => {
      this.runSweep().catch(() => {});
    }, intervalMs);
    if (typeof reminderTimer.unref === "function") {
      reminderTimer.unref();
    }
  },

  stopWorker() {
    if (reminderTimer) {
      clearInterval(reminderTimer);
      reminderTimer = null;
    }
  },
};

export default reminderSchedulerService;
