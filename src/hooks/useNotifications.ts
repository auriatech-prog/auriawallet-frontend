import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { WalletNotification } from "@/services/notificationService";

const NOTIFICATIONS_PREF_KEY = "auria_wallet_notifications_enabled";

const DEFAULT_NOTIFICATIONS: WalletNotification[] = [
  {
    id: "notif-initial-1",
    title: "Conversión completada",
    message: "Se actualizó el saldo en tu billetera AuriaWallet.",
    createdAt: "Hace 2 min",
    read: false,
    category: "conversion",
  },
  {
    id: "notif-initial-2",
    title: "Ingreso registrado",
    message: "Tenés un nuevo movimiento reflejado en tu cuenta.",
    createdAt: "Hace 15 min",
    read: false,
    category: "transaction",
  },
  {
    id: "notif-initial-3",
    title: "Sesión activa",
    message: "Autenticación verificada correctamente.",
    createdAt: "Hoy",
    read: true,
    category: "security",
  },
];

function readInitialNotificationsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_PREF_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

let currentItems: WalletNotification[] = [...DEFAULT_NOTIFICATIONS];
let notificationsEnabled = readInitialNotificationsEnabled();
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

export function getNotificationsEnabled(): boolean {
  return notificationsEnabled;
}

export function setNotificationsEnabled(enabled: boolean) {
  notificationsEnabled = enabled;
  try {
    localStorage.setItem(NOTIFICATIONS_PREF_KEY, String(enabled));
  } catch {
    // Ignorar errores de almacenamiento en modo privado
  }
  notifySubscribers();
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
  notifySubscribers();
}

export function resetNotificationsToDefault() {
  currentItems = [...DEFAULT_NOTIFICATIONS];
  notifySubscribers();
}

export function useNotificationsStore() {
  const { user } = useAuth();
  const previousUserIdRef = useRef<string | undefined>(user?.id);
  const [, rerender] = useState(0);

  useEffect(() => {
    const handleChange = () => rerender((n) => n + 1);
    subscribers.add(handleChange);
    return () => {
      subscribers.delete(handleChange);
    };
  }, []);

  useEffect(() => {
    if (previousUserIdRef.current !== user?.id) {
      previousUserIdRef.current = user?.id;
      currentItems = [...DEFAULT_NOTIFICATIONS];
      notifySubscribers();
    }
  }, [user?.id]);

  const markAsRead = (id: string) => {
    currentItems = currentItems.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    );
    notifySubscribers();
  };

  const markAllAsRead = () => {
    currentItems = currentItems.map((item) => ({ ...item, read: true }));
    notifySubscribers();
  };

  return {
    notifications: currentItems,
    notificationsEnabled,
    setNotificationsEnabled,
    markAsRead,
    markAllAsRead,
  };
}
