import { apiClient } from "@/services/apiClient";

export type NotificationCategory =
  | "transaction"
  | "conversion"
  | "security"
  | "system"
  | string;

export interface WalletNotification {
  id: string;
  title: string;
  message: string;
  category?: NotificationCategory;
  createdAt: string;
  read: boolean;
}

interface NotificationsListResponse {
  items?: WalletNotification[];
  notifications?: WalletNotification[];
  data?: WalletNotification[];
}

interface NotificationPreferenceResponse {
  enabled?: boolean;
  notificationsEnabled?: boolean;
}

function extractNotificationsList(
  payload: NotificationsListResponse | WalletNotification[],
): WalletNotification[] {
  const rawList = Array.isArray(payload)
    ? payload
    : (payload.items ?? payload.notifications ?? payload.data ?? []);

  if (!Array.isArray(rawList)) return [];

  return rawList.map((entry, index) => {
    const item = entry as unknown as Record<string, unknown>;
    return {
      id:
        (typeof item.id === "string" && item.id) ||
        (typeof item.id === "number" && String(item.id)) ||
        `notif-${index}`,
      title:
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : "Notificación",
      message: typeof item.message === "string" ? item.message : "",
      category: typeof item.category === "string" ? item.category : "system",
      createdAt:
        typeof item.createdAt === "string"
          ? item.createdAt
          : typeof item.date === "string"
            ? item.date
            : "",
      read: Boolean(item.read),
    };
  });
}

export const notificationService = {
  async getNotifications(): Promise<WalletNotification[]> {
    const response = await apiClient.get<
      NotificationsListResponse | WalletNotification[]
    >("/api/notifications");
    return extractNotificationsList(response);
  },

  async markAsRead(id: string): Promise<void> {
    await apiClient.patch<void>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
    );
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch<void>("/api/notifications/read-all");
  },

  async getPreferences(): Promise<boolean> {
    const response = await apiClient.get<NotificationPreferenceResponse>(
      "/api/notifications/preferences",
    );
    if (typeof response?.enabled === "boolean") {
      return response.enabled;
    }
    if (typeof response?.notificationsEnabled === "boolean") {
      return response.notificationsEnabled;
    }
    return true;
  },

  async updatePreferences(enabled: boolean): Promise<boolean> {
    const response = await apiClient.patch<NotificationPreferenceResponse>(
      "/api/notifications/preferences",
      { enabled },
    );
    if (typeof response?.enabled === "boolean") {
      return response.enabled;
    }
    if (typeof response?.notificationsEnabled === "boolean") {
      return response.notificationsEnabled;
    }
    return enabled;
  },
};
