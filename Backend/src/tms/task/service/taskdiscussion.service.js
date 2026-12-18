import { Op } from "sequelize";
import { TaskDiscussion, Task, Employee, Project } from "../models/index.js";
import User from "../../../user/models/user.model.js";
import UserPreference from "../../../user/models/userPreference.model.js";
import Notification from "../../notification/models/notification.model.js";
import notificationOutboxService from "../../notification/service/notificationOutbox.service.js";
import eventBus from "../../events/eventBus.service.js";
import env from "../../../config/env.js";

export function parseMentions(message) {
  if (!message || typeof message !== "string") return [];
  const matches = message.matchAll(/(?:^|\s)@([a-zA-Z0-9._+-]+(?:@[a-zA-Z0-9.-]+)?)/g);
  const tokens = new Set();
  for (const m of matches) {
    if (m[1]) tokens.add(m[1].trim().toLowerCase());
  }
  return Array.from(tokens);
}

const taskDiscussionService = {
  async addDiscussion({
    task_id,
    user_id,
    user_name,
    user_email,
    user_role,
    user_image,
    message,
    attachments,
  }) {
    const discussion = await TaskDiscussion.create({
      task_id,
      user_id,
      user_name,
      user_email,
      user_role,
      user_image,
      message,
      attachments,
    });

    const plain = discussion.get({ plain: true });
    let parsedAttachments = plain.attachments;
    if (typeof parsedAttachments === "string") {
      try {
        parsedAttachments = JSON.parse(parsedAttachments);
      } catch {
        parsedAttachments = [];
      }
    }

    const formatted = {
      ...plain,
      attachments: Array.isArray(parsedAttachments) ? parsedAttachments : [],
      user: {
        id: plain.user_id,
        name: plain.user_name || "Unknown",
        email: plain.user_email || "",
        image_url: plain.user_image || "",
      },
    };

    // Fire notifications, mentions, and real-time SSE events (best-effort)
    try {
      const task = await Task.findByPk(task_id, {
        include: [
          {
            model: Employee,
            as: "assignees",
            attributes: ["id", "name", "email"],
            through: { attributes: [] },
          },
          {
            model: Project,
            as: "project",
            attributes: ["id", "name", "project_lead"],
          },
        ],
      });

      if (task) {
        const mentionTokens = parseMentions(message);
        const mentionedUsers = [];
        if (mentionTokens.length > 0) {
          const allActiveUsers = await User.findAll({
            where: { is_active: true, deleted_by: null },
            attributes: ["id", "username", "email"],
          });
          for (const u of allActiveUsers) {
            const uname = String(u.username || "").toLowerCase();
            const uemail = String(u.email || "").toLowerCase();
            const localPart = uemail.split("@")[0];
            if (
              mentionTokens.includes(uname) ||
              mentionTokens.includes(uemail) ||
              mentionTokens.includes(localPart)
            ) {
              mentionedUsers.push(u);
            }
          }
        }

        // Gather assignee + creator + project lead users
        const assigneeEmails = (task.assignees || [])
          .map((a) => a.email)
          .filter(Boolean);
        if (task.created_by_email) assigneeEmails.push(task.created_by_email);

        if (task.project?.project_lead) {
          const leadEmp = await Employee.findByPk(task.project.project_lead, {
            attributes: ["email"],
          });
          if (leadEmp?.email) assigneeEmails.push(leadEmp.email);
        }

        const participantUsers =
          assigneeEmails.length > 0
            ? await User.findAll({
                where: {
                  email: { [Op.in]: [...new Set(assigneeEmails)] },
                  is_active: true,
                  deleted_by: null,
                },
                attributes: ["id", "username", "email"],
              })
            : [];

        const mentionedIdSet = new Set(mentionedUsers.map((u) => String(u.id)));
        const allRecipientsMap = new Map();
        for (const u of [...mentionedUsers, ...participantUsers]) {
          if (String(u.id) === String(user_id)) continue; // don't notify author
          allRecipientsMap.set(String(u.id), u);
        }

        const recipientIds = Array.from(allRecipientsMap.keys());
        const prefs =
          recipientIds.length > 0
            ? await UserPreference.findAll({
                where: { user_id: { [Op.in]: recipientIds } },
              })
            : [];
        const prefMap = new Map(prefs.map((p) => [String(p.user_id), p]));

        const preview = String(message || "").slice(0, 140);

        for (const [recipientId, recipient] of allRecipientsMap.entries()) {
          const isMentioned = mentionedIdSet.has(recipientId);
          const pref = prefMap.get(recipientId);

          if (isMentioned && pref && pref.mention_notifications === false) {
            continue;
          }
          if (!isMentioned && pref && pref.task_notifications === false) {
            continue;
          }

          const notifType = isMentioned ? "TASK_MENTION" : "TASK_COMMENT";
          const title = isMentioned
            ? `${user_name || "Someone"} mentioned you`
            : `New comment on "${task.title}"`;
          const body = isMentioned
            ? `${user_name || "Someone"} mentioned you in "${task.title}": ${preview}`
            : `${user_name || "Someone"} commented: ${preview}`;

          const notification = await Notification.create({
            user_id: recipient.id,
            user_email: recipient.email,
            type: notifType,
            title,
            message: body,
            task_id: task.id,
            project_id: task.project_id,
            metadata: {
              discussion_id: plain.id,
              author_id: user_id,
              author_name: user_name,
              mentioned: isMentioned,
            },
            is_sent: false,
          });

          eventBus.emitToUsers([recipient.id], "notification:created", {
            notification: notification.get({ plain: true }),
          });

          await notificationOutboxService.enqueuePush("DIRECT_NOTIFICATION", {
            userId: recipient.id,
            notificationId: notification.id,
            title,
            body,
            taskId: task.id,
            projectId: task.project_id,
          });

          if ((!pref || pref.email_notifications !== false) && recipient.email) {
            await notificationOutboxService.enqueueEmail({
              to: recipient.email,
              subject: title,
              html: `<div style="font-family:Arial,sans-serif"><h3>${title}</h3><p>${body}</p><p><a href="${env.CLIENT_URL}/tasks/${task.id}">View Discussion</a></p></div>`,
              type: notifType,
            });
          }
        }

        // Emit live discussion event to everyone involved (including admins)
        const adminUsers = await User.findAll({
          where: { role: { [Op.in]: ["Admin", "Super Admin"] }, is_active: true },
          attributes: ["id"],
        });
        const sseRecipients = [
          ...recipientIds,
          String(user_id),
          ...adminUsers.map((a) => String(a.id)),
        ];
        eventBus.emitToUsers(sseRecipients, "discussion:created", {
          taskId: task_id,
          projectId: task.project_id,
          discussion: formatted,
        });
      }
    } catch (err) {
      console.error("Failed to dispatch discussion notifications/SSE:", err?.message);
    }

    return formatted;
  },

  async getDiscussionsByTask(task_id) {
    const discussions = await TaskDiscussion.findAll({
      where: { task_id },
      order: [["createdAt", "ASC"]],
    });

    return discussions.map((d) => {
      const plain = d.get({ plain: true });
      let parsedAttachments = plain.attachments;
      if (typeof parsedAttachments === "string") {
        try {
          parsedAttachments = JSON.parse(parsedAttachments);
        } catch {
          parsedAttachments = [];
        }
      }

      return {
        ...plain,
        attachments: Array.isArray(parsedAttachments) ? parsedAttachments : [],
        user: {
          id: plain.user_id,
          name: plain.user_name || "Unknown",
          email: plain.user_email || "",
          image_url: plain.user_image || "",
        },
      };
    });
  },

  async deleteDiscussion(id, user_id) {
    const discussion = await TaskDiscussion.findByPk(id);
    if (!discussion) throw new Error("Discussion not found");
    await discussion.destroy();
    return { message: "Discussion deleted" };
  },
};

export default taskDiscussionService;
