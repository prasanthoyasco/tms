import apiClient from "../../lib/apiClient";
import {
  AppNotification,
  NotificationListResponse,
  NotificationStats,
} from "../../types/notification";

export const getNotificationsApi = (params?: {
  page?: number;
  limit?: number;
  is_read?: boolean;
  type?: string;
  sort_by?: string;
  sort_order?: "ASC" | "DESC";
}) => apiClient.get<{ data: NotificationListResponse }>("/tms/notifications", { params });

export const getUnreadCountApi = () =>
  apiClient.get<{ data: { count: number } }>("/tms/notifications/unread-count");

export const getRecentNotificationsApi = (days: number = 7) =>
  apiClient.get<{ data: AppNotification[] }>("/tms/notifications/recent", {
    params: { days },
  });

export const getNotificationStatsApi = () =>
  apiClient.get<{ data: NotificationStats }>("/tms/notifications/stats");

export const getNotificationByIdApi = (id: string) =>
  apiClient.get<{ data: AppNotification }>(`/tms/notifications/${id}`);

export const markNotificationAsReadApi = (id: string) =>
  apiClient.patch<{ data: AppNotification }>(`/tms/notifications/${id}/read`);

export const markAllNotificationsAsReadApi = () =>
  apiClient.patch<{ data: { message: string; count: number } }>(
    "/tms/notifications/mark-all-read"
  );

export const deleteNotificationApi = (id: string) =>
  apiClient.delete<{ data: { message: string } }>(`/tms/notifications/${id}`);

export const deleteAllNotificationsApi = () =>
  apiClient.delete<{ data: { message: string; count: number } }>("/tms/notifications");

export const getVapidPublicKeyApi = () =>
  apiClient.get<{ data: { publicKey: string } }>("/tms/notifications/push/public-key");

export const subscribeToPushApi = (
  subscription: PushSubscription | PushSubscriptionJSON
) =>
  apiClient.post<{ data: unknown }>("/tms/notifications/push/subscribe", {
    subscription:
      subscription instanceof PushSubscription
        ? subscription.toJSON()
        : subscription,
  });

export const unsubscribeFromPushApi = (endpoint: string) =>
  apiClient.post<{ data: unknown }>("/tms/notifications/push/unsubscribe", {
    endpoint,
  });
