import { Op } from "sequelize";
import NotificationJob from "../models/notificationJob.model.js";
import transporter, { VERIFIED_SENDER } from "../../../utils/mailer.js";
import pushNotificationService from "./pushNotification.service.js";
import Employee from "../../employee/models/employee.model.js";
import Project from "../../project/models/project.models.js";
import Task from "../../task/models/task.models.js";
import env from "../../../config/env.js";
import {
  acquireDistributedLock,
  releaseDistributedLock,
} from "../../../config/redis.js";

let workerTimer = null;
let isProcessing = false;

function computeBackoffMs(attempts) {
  return Math.min(60 * 60 * 1000, 5000 * Math.pow(2, Math.max(0, attempts - 1)));
}

async function executeJob(job) {
  const payload =
    typeof job.payload === "string" ? JSON.parse(job.payload) : job.payload;

  if (job.channel === "email") {
    await transporter.sendMail({
      from: payload.from || `"${env.APP_NAME}" <${VERIFIED_SENDER}>`,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
    });
    return;
  }

  if (job.channel === "push") {
    if (job.type === "TASK_CREATED") {
      const [task, employee, project] = await Promise.all([
        Task.findByPk(payload.taskId),
        Employee.findByPk(payload.employeeId),
        Project.findByPk(payload.projectId),
      ]);
      if (task && employee && project) {
        await pushNotificationService.notifyTaskCreated(
          task,
          employee,
          payload.actor || null,
          project
        );
      }
      return;
    }

    if (job.type === "TASK_STATUS_UPDATED") {
      const [task, employee, project] = await Promise.all([
        Task.findByPk(payload.taskId),
        Employee.findByPk(payload.employeeId),
        Project.findByPk(payload.projectId),
      ]);
      if (task && employee && project) {
        await pushNotificationService.notifyTaskStatusUpdated(
          task,
          employee,
          payload.actor || null,
          project,
          payload.oldStatus,
          payload.newStatus
        );
      }
      return;
    }

    if (job.type === "NOTIFY_SUPER_ADMINS") {
      const [task, project] = await Promise.all([
        Task.findByPk(payload.taskId),
        Project.findByPk(payload.projectId),
      ]);
      if (task && project) {
        await pushNotificationService.notifySuperAdmins(
          task,
          project,
          payload.eventType,
          payload.details || {}
        );
      }
      return;
    }

    if (job.type === "DIRECT_NOTIFICATION") {
      if (payload.userId) {
        await pushNotificationService.sendToUser(payload.userId, {
          title: payload.title,
          body: payload.body,
          icon: "/icon-192x192.png",
          badge: "/badge-72x72.png",
          data: {
            notificationId: payload.notificationId,
            taskId: payload.taskId,
            projectId: payload.projectId,
            url: payload.taskId ? `/tasks/${payload.taskId}` : "/",
          },
        });
      }
      return;
    }
  }

  throw new Error(`Unknown notification job: ${job.channel}/${job.type}`);
}

const notificationOutboxService = {
  async enqueue(channel, type, payload, options = {}) {
    const job = await NotificationJob.create(
      {
        channel,
        type,
        payload,
        status: "pending",
        next_run_at: new Date(),
      },
      options.transaction ? { transaction: options.transaction } : undefined
    );

    if (!options.transaction) {
      setImmediate(() => {
        this.processPending().catch(() => {});
      });
    }

    return job;
  },

  async enqueueEmail({ to, subject, html, type = "GENERIC_EMAIL" }, options = {}) {
    return this.enqueue("email", type, { to, subject, html }, options);
  },

  async enqueuePush(type, payload, options = {}) {
    return this.enqueue("push", type, payload, options);
  },

  async processPending(batchSize = 10) {
    if (isProcessing) return;
    const locked = await acquireDistributedLock("tms:lock:notification-outbox", 30_000);
    if (!locked) return;
    isProcessing = true;

    try {
      const jobs = await NotificationJob.findAll({
        where: {
          status: "pending",
          next_run_at: { [Op.lte]: new Date() },
        },
        order: [["createdAt", "ASC"]],
        limit: batchSize,
      });

      for (const job of jobs) {
        const [claimed] = await NotificationJob.update(
          { status: "processing" },
          { where: { id: job.id, status: "pending" } }
        );
        if (!claimed) continue;

        try {
          await executeJob(job);
          await job.update({ status: "completed", last_error: null });
        } catch (err) {
          const attempts = job.attempts + 1;
          const isFinal = attempts >= job.max_attempts;
          await job.update({
            attempts,
            status: isFinal ? "failed" : "pending",
            next_run_at: isFinal
              ? job.next_run_at
              : new Date(Date.now() + computeBackoffMs(attempts)),
            last_error: err?.message || String(err),
          });
        }
      }
    } finally {
      isProcessing = false;
      await releaseDistributedLock("tms:lock:notification-outbox");
    }
  },

  startWorker(intervalMs = 15_000) {
    if (workerTimer) return;
    workerTimer = setInterval(() => {
      this.processPending().catch((err) => {
        console.error("Notification outbox worker error:", err.message);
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

export default notificationOutboxService;
