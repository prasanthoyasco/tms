import notificationService from "../service/notification.service.js";
import pushNotificationService from "../service/pushNotification.service.js";

const notificationController = {
  /**
   * Get VAPID public key for client-side push subscription
   */
  async getPublicKey(req, res) {
    try {
      const publicKey = pushNotificationService.getPublicKey();
      return res.sendSuccess({ publicKey }, "VAPID public key retrieved");
    } catch (error) {
      return res.sendError(error.message || "Failed to get public key");
    }
  },

  /**
   * Subscribe to push notifications
   */
  async subscribe(req, res) {
    try {
      const { subscription } = req.body;
      const userId = req.user?.id;
      const userEmail = req.user?.email;
      const userAgent = req.headers["user-agent"];

      if (!subscription || !subscription.endpoint || !subscription.keys) {
        return res.sendError("Invalid subscription data");
      }

      const result = await pushNotificationService.subscribe(
        userId,
        userEmail,
        subscription,
        userAgent
      );

      return res.sendSuccess(
        result,
        "Successfully subscribed to push notifications"
      );
    } catch (error) {
      return res.sendError(
        error.message || "Failed to subscribe to push notifications"
      );
    }
  },

  /**
   * Unsubscribe from push notifications
   */
  async unsubscribe(req, res) {
    try {
      const { endpoint } = req.body;
      const userId = req.user?.id;

      if (!endpoint) {
        return res.sendError("Endpoint is required");
      }

      const result = await pushNotificationService.unsubscribe(
        userId,
        endpoint
      );

      return res.sendSuccess(result, "Successfully unsubscribed");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to unsubscribe from push notifications"
      );
    }
  },

  /**
   * Get all notifications for the current user
   */
  async getNotifications(req, res) {
    try {
      const userId = req.user?.id;
      const notifications = await notificationService.getUserNotifications(
        userId,
        req.query
      );

      return res.sendSuccess(notifications, "Notifications fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch notifications");
    }
  },

  /**
   * Get unread notification count
   */
  async getUnreadCount(req, res) {
    try {
      const userId = req.user?.id;
      const count = await notificationService.getUnreadCount(userId);

      return res.sendSuccess({ count }, "Unread count fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch unread count");
    }
  },

  /**
   * Mark notification as read
   */
  async markAsRead(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      const notification = await notificationService.markAsRead(id, userId);

      return res.sendSuccess(
        notification,
        "Notification marked as read"
      );
    } catch (error) {
      return res.sendError(
        error.message || "Failed to mark notification as read"
      );
    }
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(req, res) {
    try {
      const userId = req.user?.id;
      const result = await notificationService.markAllAsRead(userId);

      return res.sendSuccess(result, "All notifications marked as read");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to mark all notifications as read"
      );
    }
  },

  /**
   * Delete notification
   */
  async deleteNotification(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      const result = await notificationService.deleteNotification(id, userId);

      return res.sendSuccess(result, "Notification deleted successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to delete notification");
    }
  },

  /**
   * Delete all notifications
   */
  async deleteAllNotifications(req, res) {
    try {
      const userId = req.user?.id;
      const result = await notificationService.deleteAllNotifications(userId);

      return res.sendSuccess(result, "All notifications deleted");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to delete all notifications"
      );
    }
  },

  /**
   * Get notification by ID
   */
  async getById(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      const notification = await notificationService.getById(id, userId);

      return res.sendSuccess(notification, "Notification fetched successfully");
    } catch (error) {
      return res.sendError(error.message || "Failed to fetch notification");
    }
  },

  /**
   * Get recent notifications
   */
  async getRecentNotifications(req, res) {
    try {
      const userId = req.user?.id;
      const parsedDays = parseInt(req.query.days, 10);
      const boundedDays =
        Number.isFinite(parsedDays) && parsedDays > 0
          ? Math.min(parsedDays, 365)
          : 7;

      const notifications = await notificationService.getRecentNotifications(
        userId,
        boundedDays
      );

      return res.sendSuccess(
        notifications,
        "Recent notifications fetched successfully"
      );
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch recent notifications"
      );
    }
  },

  /**
   * Get notification statistics
   */
  async getStats(req, res) {
    try {
      const userId = req.user?.id;
      const stats = await notificationService.getNotificationStats(userId);

      return res.sendSuccess(stats, "Notification stats fetched successfully");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to fetch notification stats"
      );
    }
  },

  /**
   * Test push notification (for development/testing)
   */
  async testPushNotification(req, res) {
    try {
      const userId = req.user?.id;
      const { title = "Test Notification", message = "This is a test notification" } = req.body;

      const payload = {
        title,
        body: message,
        icon: "/icon-192x192.png",
        badge: "/badge-72x72.png",
        data: {
          type: "TEST",
          url: "/",
        },
      };

      const result = await pushNotificationService.sendToUser(userId, payload);

      return res.sendSuccess(result, "Test notification sent");
    } catch (error) {
      return res.sendError(
        error.message || "Failed to send test notification"
      );
    }
  },

  /**
   * Get push notification diagnostics (for debugging)
   */
  async getPushDiagnostics(req, res) {
    try {
      const userId = req.user?.id;
      const userEmail = req.user?.email;
      
      // Import models
      const PushSubscription = (await import("../models/pushSubscription.model.js")).default;
      
      // Get user's subscriptions
      const subscriptions = await PushSubscription.findAll({
        where: { user_id: userId },
        order: [['createdAt', 'DESC']]
      });
      
      // Get VAPID public key
      const vapidPublicKey = pushNotificationService.getPublicKey();
      
      // Check if VAPID keys are configured
      const vapidConfigured = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
      
      const diagnostics = {
        user: {
          id: userId,
          email: userEmail,
          role: req.user?.role
        },
        vapid: {
          configured: vapidConfigured,
          publicKey: vapidPublicKey.substring(0, 20) + '...',
          usingDefaults: !process.env.VAPID_PUBLIC_KEY
        },
        subscriptions: {
          total: subscriptions.length,
          active: subscriptions.filter(s => s.is_active).length,
          inactive: subscriptions.filter(s => !s.is_active).length,
          details: subscriptions.map(s => ({
            id: s.id,
            endpoint: s.endpoint.substring(0, 50) + '...',
            isActive: s.is_active,
            createdAt: s.createdAt,
            lastUsedAt: s.last_used_at,
            userAgent: s.user_agent
          }))
        },
        recommendations: []
      };
      
      // Add recommendations
      if (subscriptions.length === 0) {
        diagnostics.recommendations.push("No push subscriptions found. User needs to grant notification permission and subscribe.");
      }
      if (subscriptions.filter(s => s.is_active).length === 0 && subscriptions.length > 0) {
        diagnostics.recommendations.push("All subscriptions are inactive. User may need to re-subscribe.");
      }
      if (!vapidConfigured) {
        diagnostics.recommendations.push("VAPID keys are using defaults. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in .env for production.");
      }
      
      return res.sendSuccess(diagnostics, "Push notification diagnostics retrieved");
    } catch (error) {
      console.error("Error in getPushDiagnostics:", error);
      return res.sendError(error.message || "Failed to get push diagnostics");
    }
  },

  /**
   * Test employee notification (for debugging employee notification issues)
   */
  async testEmployeeNotification(req, res) {
    try {
      const { employeeEmail } = req.body;
      
      if (!employeeEmail) {
        return res.sendError("employeeEmail is required");
      }
      
      // Import models
      const Employee = (await import("../../employee/models/employee.model.js")).default;
      const User = (await import("../../../user/models/user.model.js")).default;
      const Notification = (await import("../models/notification.model.js")).default;
      
      // Find employee
      const employee = await Employee.findOne({ where: { email: employeeEmail } });
      if (!employee) {
        return res.sendError(`Employee not found with email: ${employeeEmail}`);
      }
      
      // Find user
      const user = await User.findOne({ where: { email: employeeEmail } });
      if (!user) {
        return res.sendError(`User account not found for employee: ${employeeEmail}. Please run the createMissingUserAccounts script.`);
      }
      
      // Create test notification
      const notification = await Notification.create({
        user_id: user.id,
        user_email: user.email,
        type: "TEST",
        title: "Test Employee Notification",
        message: "This is a test notification to verify employee notifications are working",
        is_sent: false,
      });
      
      // Send push notification
      const payload = {
        title: "Test Employee Notification",
        body: "This is a test notification to verify employee notifications are working",
        icon: "/icon-192x192.png",
        badge: "/badge-72x72.png",
        data: { 
          type: "TEST",
          notificationId: notification.id,
        },
      };
      
      const pushResult = await pushNotificationService.sendToUser(user.id, payload);
      
      // Mark as sent if push was successful
      if (pushResult.sent > 0) {
        await notification.update({ is_sent: true, sent_at: new Date() });
      }
      
      return res.sendSuccess({
        employee: { 
          id: employee.id, 
          name: employee.name, 
          email: employee.email,
          is_active: employee.is_active 
        },
        user: { 
          id: user.id, 
          role: user.role, 
          email: user.email,
          is_active: user.is_active 
        },
        notification: { 
          id: notification.id,
          is_sent: notification.is_sent 
        },
        pushResult,
      }, "Test notification sent to employee");
    } catch (error) {
      console.error("Error in testEmployeeNotification:", error);
      return res.sendError(error.message || "Failed to send test employee notification");
    }
  },
};

export default notificationController;
