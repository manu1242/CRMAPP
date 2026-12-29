import { AxiosRequestConfig } from 'axios';
import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import { NotificationItem, TodayTaskItem } from '../authorization/models/Notification';

export interface NotificationResponse {
  success: boolean;
  count: number;
  unreadCount: number;
  taskCount: number;
  totalCount: number;
  notifications: NotificationItem[];
  tasks: TodayTaskItem[];
  message?: string;
}

export interface UnreadCountResponse {
  totalCount: number;
  unreadCount: number;
  taskCount: number;
}

export interface ServerNotificationTarget {
  status: string;
  message?: string;
  entityType?: string | null;
  entityId?: number | null;
  leadId?: number | null;
  followUpId?: number | null;
  link?: string | null;
}

export interface PushDiagnostics {
  storageReady?: boolean;
  thisDeviceRegistered?: boolean;
  expoRegistered?: boolean;
  nativeRegistered?: boolean;
  lastRegisteredAtUtc?: string | null;
  otherDeviceCount?: number;
  firebaseConfigured?: boolean;
}

const NOTIFICATION_GET_ENDPOINTS = [
  API_ENDPOINTS.NOTIFICATION.GET_NOTIFICATIONS, // /api/v1/notifications
  '/api/notifications',
  '/notification/getnotifications',
  '/Notification/GetNotifications',
  '/api/Notification/GetNotifications',
];

export const NotificationService = {
  getNotifications: async (): Promise<NotificationResponse> => {
    let rawRes: any = null;
    let lastError: any = null;

    for (const url of NOTIFICATION_GET_ENDPOINTS) {
      try {
        rawRes = await apiClient.get<any>(url);
        if (rawRes) break;
      } catch (err: any) {
        lastError = err;
        if (err?.response?.status === 404) {
          // Try next fallback endpoint
          continue;
        }
        // Non-404 error (e.g., network or 401), break to avoid infinite loops
        break;
      }
    }

    if (!rawRes) {
      // If all endpoints 404 or backend hasn't initialized notifications yet, return empty safe response
      return {
        success: false,
        count: 0,
        unreadCount: 0,
        taskCount: 0,
        totalCount: 0,
        notifications: [],
        tasks: [],
        message: lastError?.message || 'No notification endpoint available',
      };
    }

    const data = rawRes?.data || rawRes || {};
    const rawNotifications: any[] = data.notifications || rawRes?.notifications || (Array.isArray(data) ? data : []);
    const rawTasks: any[] = data.tasks || rawRes?.tasks || [];

    const notifications: NotificationItem[] = rawNotifications.map((n: any) => ({
      ...n,
      id: n.notificationId ?? n.id,
      notificationId: n.notificationId ?? n.id,
      createdOnFormatted: n.createdOnFormatted || n.createdOn,
    }));

    const tasks: TodayTaskItem[] = rawTasks.map((t: any) => ({
      leadId: t.leadId,
      encodedId: t.encodedId,
      followUpId: t.followUpId,
      name: t.name,
      contact: t.contact,
      stage: t.stage,
      status: t.status,
      followUpTime: t.followUpTime,
      followUpDate: t.followUpDate,
    }));

    const unreadCount = data.unreadCount ?? rawRes?.unreadCount ?? notifications.filter((n) => !n.isRead).length;
    const taskCount = data.taskCount ?? tasks.length;
    const totalCount = data.totalCount ?? notifications.length;

    return {
      success: rawRes?.success ?? true,
      count: unreadCount,
      unreadCount,
      taskCount,
      totalCount,
      notifications,
      tasks,
      message: rawRes?.message,
    };
  },

  getUnreadCount: async (): Promise<UnreadCountResponse> => {
    try {
      const rawRes = await apiClient.get<any>(API_ENDPOINTS.NOTIFICATION.GET_UNREAD_COUNT);
      const data = rawRes?.data || rawRes || {};
      return {
        totalCount: data.totalCount ?? 0,
        unreadCount: data.unreadCount ?? 0,
        taskCount: data.taskCount ?? 0,
      };
    } catch {
      return { totalCount: 0, unreadCount: 0, taskCount: 0 };
    }
  },

  markAsRead: async (notificationId: number | string): Promise<{ success: boolean }> => {
    try {
      return await apiClient.post<{ success: boolean }>(
        API_ENDPOINTS.NOTIFICATION.MARK_AS_READ(notificationId),
        { notificationId: Number(notificationId) || notificationId }
      );
    } catch {
      // Fallback to legacy endpoint if /api/v1/ 404s
      return await apiClient.post<{ success: boolean }>(
        `/Notification/MarkAsRead?notificationId=${notificationId}`
      );
    }
  },

  markAllAsRead: async (): Promise<{ success: boolean; data?: any }> => {
    try {
      return await apiClient.post<{ success: boolean; data?: any }>(API_ENDPOINTS.NOTIFICATION.MARK_ALL_READ);
    } catch {
      return await apiClient.post<{ success: boolean; data?: any }>('/Notification/MarkAllAsRead');
    }
  },

  clearAllNotifications: async (): Promise<{ success: boolean; message?: string }> => {
    try {
      return await apiClient.delete<{ success: boolean; message?: string }>(
        API_ENDPOINTS.NOTIFICATION.CLEAR_ALL
      );
    } catch {
      return await apiClient.post<{ success: boolean; message?: string }>(
        '/Notification/ClearAllNotifications'
      );
    }
  },

  clearNotification: async (id: number | string): Promise<{ success: boolean; message?: string }> => {
    try {
      return await apiClient.delete<{ success: boolean; message?: string }>(
        API_ENDPOINTS.NOTIFICATION.CLEAR_NOTIFICATION(id)
      );
    } catch {
      return await apiClient.post<{ success: boolean; message?: string }>(
        `/api/v1/notifications/clear/${id}`
      );
    }
  },

  /**
   * Registers this phone for the signed-in user.
   * @param token        Expo push token (delivered through the Expo Push service)
   * @param deviceToken  Android only: native FCM token (delivered through Firebase)
   * No fallback to the older endpoint: it stores whatever it gets as a Firebase token, and an Expo token
   * saved there can never be delivered.
   */
  saveDeviceToken: async (
    token: string,
    platform: string,
    deviceToken?: string | null
  ): Promise<{ success: boolean; message?: string; data?: any }> =>
    apiClient.post(API_ENDPOINTS.NOTIFICATION.API_SAVE_TOKEN, { token, platform, deviceToken: deviceToken || undefined }),

  /** Marks the in-app notification behind a tapped push as read (by id, else by type + entity). */
  markReadFromPush: async (payload: {
    notificationId?: number;
    type?: string;
    relatedEntityId?: number;
    relatedEntityType?: string;
  }): Promise<void> => {
    await apiClient.post(API_ENDPOINTS.NOTIFICATION.MARK_READ_BY_ENTITY, payload);
  },

  /** Takes this phone off the push list of the user in `config` (sign-out uses the ended session's token). */
  unregisterDeviceToken: async (
    token: string | null,
    deviceToken: string | null,
    config?: AxiosRequestConfig
  ): Promise<{ success: boolean; message?: string }> =>
    apiClient.post(
      API_ENDPOINTS.NOTIFICATION.API_UNREGISTER_TOKEN,
      { token: token ?? '', deviceToken: deviceToken || undefined },
      config
    ),

  /** Sends a test push to the signed-in user's own devices. */
  sendTestNotification: async (): Promise<{ success: boolean; message?: string; data?: any }> =>
    apiClient.post(API_ENDPOINTS.NOTIFICATION.API_TEST_NOTIFICATION, {}),

  /** What a tapped notification should open, checked against what this user may see. */
  resolveTarget: async (query: { notificationId?: number; followUpId?: number }): Promise<ServerNotificationTarget | null> => {
    const res = await apiClient.get<any>(API_ENDPOINTS.NOTIFICATION.RESOLVE, query);
    return res?.data ?? null;
  },

  /** Does the server know this phone? The tokens are only compared; the answer never contains one. */
  getPushDiagnostics: async (token: string | null, deviceToken: string | null): Promise<PushDiagnostics> => {
    const res = await apiClient.post<any>(API_ENDPOINTS.NOTIFICATION.DIAGNOSTICS, { token, deviceToken });
    return res?.data ?? {};
  },
};
