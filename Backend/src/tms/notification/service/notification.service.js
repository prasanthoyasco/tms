import Notification from "../models/notification.model.js";
import { Op } from "sequelize";
import { parsePaginationAndSort } from "../../../utils/pagination.js";

const NOTIFICATION_SORT_FIELDS = ["createdAt", "updatedAt", "is_read", "type"];

const notificationService = {
  /**
   * Get all notifications for a user
   */
  async getUserNotifications(userId, options = {}) {
    const { is_read, type } = options;
    const { page, limit, offset, sort_by, sort_order } = parsePaginationAndSort(
      options,
      {
        allowedSortFields: NOTIFICATION_SORT_FIELDS,
        defaultSortBy: "createdAt",
        defaultSortOrder: "DESC",
        defaultLimit: 20,
        maxLimit: 100,
      }
    );

    const where = { user_id: userId, is_active: true };

    if (typeof is_read !== "undefined") {
      where.is_read = is_read;
    }

    if (type) {
      where.type = type;
    }

    const { count, rows } = await Notification.findAndCountAll({
      where,
      limit,
      offset,
      order: [[sort_by, sort_order]],
    });

    return {
      total: count,
      currentPage: page,
      totalPages: Math.ceil(count / limit),
      unreadCount: await this.getUnreadCount(userId),
      data: rows,
    };
  },

  /**
   * Get unread notification count for a user
   */
  async getUnreadCount(userId) {
    return Notification.count({
      where: {
        user_id: userId,
        is_read: false,
        is_active: true,
      },
    });
  },

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId },
    });

    if (!notification) {
      throw new Error("Notification not found");
    }

    if (!notification.is_read) {
      await notification.update({
        is_read: true,
        read_at: new Date(),
      });
    }

    return notification;
  },

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId) {
    const result = await Notification.update(
      {
        is_read: true,
        read_at: new Date(),
      },
      {
        where: {
          user_id: userId,
          is_read: false,
          is_active: true,
        },
      }
    );

    return {
      message: "All notifications marked as read",
      count: result[0],
    };
  },

  /**
   * Delete notification (soft delete)
   */
  async deleteNotification(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId },
    });

    if (!notification) {
      throw new Error("Notification not found");
    }

    await notification.update({ is_active: false });

    return { message: "Notification deleted successfully" };
  },

  /**
   * Delete all notifications for a user
   */
  async deleteAllNotifications(userId) {
    const result = await Notification.update(
      { is_active: false },
      {
        where: {
          user_id: userId,
          is_active: true,
        },
      }
    );

    return {
      message: "All notifications deleted",
      count: result[0],
    };
  },

  /**
   * Get notification by ID
   */
  async getById(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId },
    });

    if (!notification) {
      throw new Error("Notification not found");
    }

    return notification;
  },

  /**
   * Get recent notifications (last 7 days)
   */
  async getRecentNotifications(userId, days = 7) {
    const parsedDays = parseInt(days, 10);
    const boundedDays =
      Number.isFinite(parsedDays) && parsedDays > 0
        ? Math.min(parsedDays, 365)
        : 7;

    const dateThreshold = new Date();
    dateThreshold.setDate(dateThreshold.getDate() - boundedDays);

    const notifications = await Notification.findAll({
      where: {
        user_id: userId,
        is_active: true,
        createdAt: {
          [Op.gte]: dateThreshold,
        },
      },
      order: [["createdAt", "DESC"]],
      limit: 50,
    });

    return notifications;
  },

  /**
   * Get notification statistics for a user
   */
  async getNotificationStats(userId) {
    const total = await Notification.count({
      where: { user_id: userId, is_active: true },
    });

    const unread = await Notification.count({
      where: { user_id: userId, is_read: false, is_active: true },
    });

    const byType = await Notification.findAll({
      where: { user_id: userId, is_active: true },
      attributes: [
        "type",
        [Notification.sequelize.fn("COUNT", "*"), "count"],
      ],
      group: ["type"],
      raw: true,
    });

    return {
      total,
      unread,
      read: total - unread,
      byType: byType.reduce((acc, item) => {
        acc[item.type] = parseInt(item.count);
        return acc;
      }, {}),
    };
  },
};

export default notificationService;
