import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  notificationService,
  type NotificationCategory,
  type WalletNotification,
} from "@/services/notificationService";

export type { NotificationCategory, WalletNotification };

let currentItems: WalletNotification[] = [];
let notificationsEnabled = true;
let isLoadingNotifications = false;
let hasLoadedOnce = false;
let initializedForUserId: string | undefined;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

export function getNotificationsEnabled(): boolean {
  return notificationsEnabled;
}

export async function setNotificationsEnabled(enabled: boolean): Promise<void> {
  const previousValue = notificationsEnabled;
  notificationsEnabled = enabled;
  notifySubscribers();

  try {
    const savedValue = await notificationService.updatePreferences(enabled);
    notificationsEnabled = savedValue;
    notifySubscribers();
  } catch {
    notificationsEnabled = previousValue;
    notifySubscribers();
  }
}

export async function refreshNotifications(
  userId?: string,
  options?: { showLoading?: boolean },
): Promise<void> {
  const shouldShowLoading =
    options?.showLoading ?? (!hasLoadedOnce && currentItems.length === 0);

  if (shouldShowLoading && !isLoadingNotifications) {
    isLoadingNotifications = true;
    notifySubscribers();
  }

  try {
    const [items, prefEnabled] = await Promise.all([
      notificationService.getNotifications(),
      notificationService.getPreferences().catch(() => notificationsEnabled),
    ]);
    currentItems = items;
    notificationsEnabled = prefEnabled;
    hasLoadedOnce = true;
    initializedForUserId = userId;
  } catch {
    // Mantiene el último estado conocido si falla la consulta
  } finally {
    if (isLoadingNotifications) {
      isLoadingNotifications = false;
    }
    notifySubscribers();
  }
}

export function emitNotification(
  payload: Omit<WalletNotification, "id" | "createdAt" | "read"> & {
    id?: string;
    createdAt?: string;
    read?: boolean;
  },
) {
  if (!notificationsEnabled) {
    return;
  }

  const nextItem: WalletNotification = {
    id:
      payload.id ??
      `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: payload.title,
    message: payload.message,
    createdAt: payload.createdAt ?? "Ahora",
    read: payload.read ?? false,
    category: payload.category ?? "system",
  };
  currentItems = [nextItem, ...currentItems];
  hasLoadedOnce = true;
  notifySubscribers();
}

export function resetNotificationsToDefault() {
  currentItems = [];
  hasLoadedOnce = false;
  isLoadingNotifications = false;
  initializedForUserId = undefined;
  notifySubscribers();
}

export function useNotificationsStore() {
  const { user, isAuthenticated } = useAuth();
  const previousUserIdRef = useRef<string | undefined>(user?.id);
  const [, rerender] = useState(0);

  useEffect(() => {
    const handleChange = () => rerender((n) => n + 1);
    subscribers.add(handleChange);
    return () => {
      subscribers.delete(handleChange);
    };
  }, []);

  const refresh = useCallback(
    (options?: { showLoading?: boolean }) =>
      refreshNotifications(user?.id, options),
    [user?.id],
  );

  useEffect(() => {
    const userChanged = previousUserIdRef.current !== user?.id;
    previousUserIdRef.current = user?.id;

    if (!isAuthenticated) {
      currentItems = [];
      hasLoadedOnce = false;
      isLoadingNotifications = false;
      initializedForUserId = undefined;
      notifySubscribers();
      return;
    }

    if (userChanged || initializedForUserId !== user?.id) {
      if (userChanged) {
        hasLoadedOnce = false;
        currentItems = [];
      }
      void refresh({
        showLoading: !hasLoadedOnce && currentItems.length === 0,
      });
    }
  }, [isAuthenticated, user?.id, refresh]);

  const markAsRead = useCallback(async (id: string) => {
    const previousItems = currentItems;
    currentItems = currentItems.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    );
    notifySubscribers();

    try {
      await notificationService.markAsRead(id);
    } catch {
      currentItems = previousItems;
      notifySubscribers();
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const previousItems = currentItems;
    currentItems = currentItems.map((item) => ({ ...item, read: true }));
    notifySubscribers();

    try {
      await notificationService.markAllAsRead();
    } catch {
      currentItems = previousItems;
      notifySubscribers();
    }
  }, []);

  return {
    notifications: currentItems,
    isLoadingNotifications,
    notificationsEnabled,
    setNotificationsEnabled,
    markAsRead,
    markAllAsRead,
    refreshNotifications: refresh,
  };
}
