import { apiClient } from "./apiClient";

export type NotificationCategory =
  | "transaction"
  | "conversion"
  | "security"
  | "system";

export interface WalletNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  category?: NotificationCategory;
}

// Ajustá las rutas cuando el backend confirme el contrato exacto (ej. /api/notifications)
export const notificationService = {
  list: () => apiClient.get<WalletNotification[]>("/api/notifications"),

  markAsRead: (id: string) =>
    apiClient.patch<void>(`/api/notifications/${id}/read`),

  markAllAsRead: () => apiClient.patch<void>("/api/notifications/read-all"),
};
