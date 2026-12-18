import webPush from "web-push";
import env from "../../../config/env.js";
import PushSubscription from "../models/pushSubscription.model.js";
import Notification from "../models/notification.model.js";
import User from "../../../user/models/user.model.js";
import UserPreference from "../../../user/models/userPreference.model.js";
import eventBus from "../../events/eventBus.service.js";

const VAPID_PUBLIC_KEY = env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = env.VAPID_SUBJECT;

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} else {
  console.warn("VAPID keys not configured; web push notifications are disabled.");
}

const pushNotificationService = {
  /**
   * Get VAPID public key for client-side subscription
   */
  getPublicKey() {
    if (!VAPID_PUBLIC_KEY) {
      throw new Error("VAPID public key is not configured");
    }
    return VAPID_PUBLIC_KEY;
  },

  /**
   * Subscribe a user to push notifications
   */
  async subscribe(userId, userEmail, subscription, userAgent = null) {
    try {
      // Check if subscription already exists
      const existing = await PushSubscription.findOne({
        where: { endpoint: subscription.endpoint },
      });

      if (existing) {
        // Update existing subscription
        await existing.update({
          user_id: userId,
          user_email: userEmail,
          keys: subscription.keys,
          user_agent: userAgent,
          is_active: true,
          last_used_at: new Date(),
        });
        return existing;
      }

      // Create new subscription
      const newSubscription = await PushSubscription.create({
        user_id: userId,
        user_email: userEmail,
        endpoint: subscription.endpoint,
        keys: subscription.keys,
        user_agent: userAgent,
        is_active: true,
        last_used_at: new Date(),
      });

      return newSubscription;
    } catch (error) {
      console.error("❌ Error subscribing to push notifications:", error);
      throw error;
    }
  },

  /**
   * Unsubscribe a user from push notifications
   */
  async unsubscribe(userId, endpoint) {
    try {
      const subscription = await PushSubscription.findOne({
        where: { user_id: userId, endpoint },
      });

      if (!subscription) {
        throw new Error("Subscription not found");
      }

      await subscription.update({ is_active: false });
      return { message: "Unsubscribed successfully" };
    } catch (error) {
      console.error("❌ Error unsubscribing from push notifications:", error);
      throw error;
    }
  },

  /**
   * Get all active subscriptions for a user
   */
  async getUserSubscriptions(userId) {
    return PushSubscription.findAll({
      where: { user_id: userId, is_active: true },
    });
  },

  /**
   * Send push notification to a specific user
   */
  async sendToUser(userId, payload) {
    try {
      if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
        return { sent: 0, failed: 0 };
      }
      const subscriptions = await this.getUserSubscriptions(userId);
      console.log(`[PushService] Found ${subscriptions.length} active subscriptions for user ${userId}`);

      if (subscriptions.length === 0) {
        console.log(`⚠️ No active subscriptions for user ${userId}`);
        return { sent: 0, failed: 0 };
      }

      const results = await Promise.allSettled(
        subscriptions.map(async (sub) => {
          try {
            // Parse keys if they're stored as a string
            let keys = sub.keys;
            if (typeof keys === 'string') {
              try {
                keys = JSON.parse(keys);
              } catch (e) {
                console.error(`[PushService] Failed to parse keys for subscription ${sub.id}`);
                throw new Error('Invalid subscription keys format');
              }
            }
            
            const pushSubscription = {
              endpoint: sub.endpoint,
              keys: keys,
            };

            console.log(`[PushService] Sending to endpoint: ${sub.endpoint.substring(0, 50)}...`);
            await webPush.sendNotification(
              pushSubscription,
              JSON.stringify(payload)
            );
            console.log(`[PushService] ✅ Successfully sent to sub ${sub.id}`);

            // Update last used
            await sub.update({ last_used_at: new Date() });

            return { success: true, subscriptionId: sub.id };
          } catch (error) {
            console.error(
              `❌ Failed to send to subscription ${sub.id}:`,
              error.message
            );
            console.error(`   Status Code: ${error.statusCode || 'N/A'}`);
            console.error(`   Endpoint: ${sub.endpoint.substring(0, 80)}...`);
            console.error(`   Error Details:`, error.body || error.stack || 'No additional details');

            // If subscription is invalid (410 Gone), deactivate it
            if (error.statusCode === 410) {
              console.log(`[PushService] Deactivating expired subscription ${sub.id}`);
              await sub.update({ is_active: false });
            }

            return { success: false, subscriptionId: sub.id, error };
          }
        })
      );

      const sent = results.filter(
        (r) => r.status === "fulfilled" && r.value.success
      ).length;
      const failed = results.length - sent;

      return { sent, failed, total: results.length };
    } catch (error) {
      console.error("❌ Error sending push notification:", error);
      throw error;
    }
  },

  /**
   * Send push notification to multiple users
   */
  async sendToMultipleUsers(userIds, payload) {
    const results = await Promise.allSettled(
      userIds.map((userId) => this.sendToUser(userId, payload))
    );

    const summary = results.reduce(
      (acc, result) => {
        if (result.status === "fulfilled") {
          acc.sent += result.value.sent;
          acc.failed += result.value.failed;
        } else {
          acc.errors.push(result.reason);
        }
        return acc;
      },
      { sent: 0, failed: 0, errors: [] }
    );

    return summary;
  },

  /**
   * Create and send notification for task creation
   */
  async notifyTaskCreated(task, assignee, creator, project) {
    try {
      const title = "New Task Assigned";
      const message = `You have been assigned a new task: "${task.title}" in project "${project.name}"`;

      console.log(`[NotifyTaskCreated] Looking up User for employee: ${assignee.email}`);
      
      // Find User by email to match Employee
      const user = await User.findOne({ where: { email: assignee.email } });
      if (!user) {
          console.warn(`⚠️ No User found for employee ${assignee.email}, skipping notification`);
          console.warn(`   Employee ID: ${assignee.id}, Employee Name: ${assignee.name}`);
          return null;
      }

      console.log(`✅ Found User for employee ${assignee.email}:`);
      console.log(`   User ID: ${user.id}, Role: ${user.role}, Active: ${user.is_active}`);

      const pref = await UserPreference.findByPk(user.id).catch(() => null);
      if (pref && pref.task_notifications === false) {
        return null;
      }

      // Create notification record using User ID
      const notification = await Notification.create({
        user_id: user.id,
        user_email: assignee.email,
        type: "TASK_CREATED",
        title,
        message,
        task_id: task.id,
        project_id: project.id,
        metadata: {
          task_title: task.title,
          project_name: project.name,
          priority: task.priority,
          due_date: task.due_date_and_time,
          created_by: creator?.username || "System",
        },
        is_sent: false,
      });

      eventBus.emitToUsers([user.id], "notification:created", {
        notification: notification.get({ plain: true }),
      });

      console.log(`✅ Created in-app notification ${notification.id} for User ${user.id} (${user.email})`);

      // Send push notification using User ID
      const payload = {
        title,
        body: message,
        icon: "/icon-192x192.png",
        badge: "/badge-72x72.png",
        data: {
          notificationId: notification.id,
          taskId: task.id,
          projectId: project.id,
          type: "TASK_CREATED",
          url: `/projects/${project.id}/tasks/${task.id}`,
        },
        actions: [
          {
            action: "view",
            title: "View Task",
          },
          {
            action: "close",
            title: "Close",
          },
        ],
      };

      const result = await this.sendToUser(user.id, payload);

      // Update notification as sent
      if (result.sent > 0) {
        await notification.update({
          is_sent: true,
          sent_at: new Date(),
        });
      }

      console.log(
        `📨 Task creation notification sent to ${assignee.email} (User ${user.id}):`,
        result
      );
      return { notification, pushResult: result };
    } catch (error) {
      console.error("❌ Error in notifyTaskCreated:", error);
      throw error;
    }
  },

  /**
   * Create and send notification for task status update
   */
  async notifyTaskStatusUpdated(task, assignee, updater, project, oldStatus, newStatus) {
    try {
      const title = "Task Status Updated";
      const message = `Task "${task.title}" status changed from "${oldStatus}" to "${newStatus}"`;

      // Find User by email to match Employee
      const user = await User.findOne({ where: { email: assignee.email } });
      if (!user) {
          console.warn(`⚠️ No User found for employee ${assignee.email}, skipping notification`);
          return null;
      }

      const pref = await UserPreference.findByPk(user.id).catch(() => null);
      if (pref && pref.task_notifications === false) {
        return null;
      }

      // Create notification record using User ID
      const notification = await Notification.create({
        user_id: user.id,
        user_email: assignee.email,
        type: "TASK_STATUS_UPDATED",
        title,
        message,
        task_id: task.id,
        project_id: project.id,
        metadata: {
          task_title: task.title,
          project_name: project.name,
          old_status: oldStatus,
          new_status: newStatus,
          updated_by: updater?.username || "System",
        },
        is_sent: false,
      });

      eventBus.emitToUsers([user.id], "notification:created", {
        notification: notification.get({ plain: true }),
      });

      // Send push notification using User ID
      const payload = {
        title,
        body: message,
        icon: "/icon-192x192.png",
        badge: "/badge-72x72.png",
        data: {
          notificationId: notification.id,
          taskId: task.id,
          projectId: project.id,
          type: "TASK_STATUS_UPDATED",
          url: `/tasks/${task.id}`,
          oldStatus,
          newStatus,
        },
        actions: [
          {
            action: "view",
            title: "View Task",
          },
          {
            action: "close",
            title: "Close",
          },
        ],
      };

      const result = await this.sendToUser(user.id, payload);

      // Update notification as sent
      if (result.sent > 0) {
        await notification.update({
          is_sent: true,
          sent_at: new Date(),
        });
      }

      console.log(
        `📨 Task status update notification sent to ${assignee.email} (User ${user.id}):`,
        result
      );
      return { notification, pushResult: result };
    } catch (error) {
      console.error("❌ Error in notifyTaskStatusUpdated:", error);
      throw error;
    }
  },

  /**
   * Notify super admins about task updates
   */
  async notifySuperAdmins(task, project, type, metadata = {}) {
    try {
      // Get all super admins
      const superAdmins = await User.findAll({
        where: { role: "Super Admin", is_active: true },
      });

      if (superAdmins.length === 0) {
        console.log("⚠️ No super admins found");
        return;
      }

      const notifications = [];
      const pushResults = [];

      for (const admin of superAdmins) {
        let title, message;

        switch (type) {
          case "TASK_CREATED":
            title = "New Task Created";
            message = `A new task "${task.title}" was created in project "${project.name}"`;
            break;
          case "TASK_STATUS_UPDATED":
            title = "Task Status Updated";
            message = `Task "${task.title}" status changed to "${metadata.new_status}"`;
            break;
          case "TASK_UPDATED":
            title = "Task Updated";
            message = `Task "${task.title}" was updated in project "${project.name}"`;
            break;
          default:
            title = "Task Notification";
            message = `Task "${task.title}" in project "${project.name}"`;
        }

        // Create notification record
        const notification = await Notification.create({
          user_id: admin.id,
          user_email: admin.email,
          type,
          title,
          message,
          task_id: task.id,
          project_id: project.id,
          metadata: {
            task_title: task.title,
            project_name: project.name,
            ...metadata,
          },
          is_sent: false,
        });

        notifications.push(notification);
        eventBus.emitToUsers([admin.id], "notification:created", {
          notification: notification.get({ plain: true }),
        });

        // Send push notification
        const payload = {
          title,
          body: message,
          icon: "/icon-192x192.png",
          badge: "/badge-72x72.png",
          data: {
            notificationId: notification.id,
            taskId: task.id,
            projectId: project.id,
            type,
            url: `/tasks/${task.id}`,
          },
          actions: [
            {
              action: "view",
              title: "View Task",
            },
            {
              action: "close",
              title: "Close",
            },
          ],
        };

        const result = await this.sendToUser(admin.id, payload);
        pushResults.push(result);

        // Update notification as sent
        if (result.sent > 0) {
          await notification.update({
            is_sent: true,
            sent_at: new Date(),
          });
        }
      }

      console.log(
        `📨 Notified ${superAdmins.length} super admins about ${type}`
      );
      return { notifications, pushResults };
    } catch (error) {
      console.error("❌ Error notifying super admins:", error);
      throw error;
    }
  },
};

export default pushNotificationService;
