import { useEffect, useRef, useState } from "react";
import {
  emitNotification,
  useNotificationsStore,
} from "@/hooks/useNotifications";
import type { NotificationCategory } from "@/services/notificationService";

interface NotificationsPopoverProps {
  buttonClassName?: string;
  panelAlignClassName?: string;
  enableTestTrigger?: boolean;
}

function formatNotificationDate(rawDate: string): string {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate;
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function NotificationsPopover({
  buttonClassName = "",
  panelAlignClassName = "right-0",
  enableTestTrigger = false,
}: NotificationsPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    notifications,
    isLoadingNotifications,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useNotificationsStore();

  const refreshRef = useRef(refreshNotifications);
  const hasEmptyNotificationsRef = useRef(notifications.length === 0);

  useEffect(() => {
    refreshRef.current = refreshNotifications;
  }, [refreshNotifications]);

  useEffect(() => {
    hasEmptyNotificationsRef.current = notifications.length === 0;
  }, [notifications.length]);

  const unreadCount = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    if (!isOpen) return;
    void refreshRef.current({
      showLoading: hasEmptyNotificationsRef.current,
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleSimulateIncoming = () => {
    const samples: {
      title: string;
      message: string;
      category: NotificationCategory;
    }[] = [
      {
        title: "Cotización actualizada",
        message: "Las tasas de cambio acaban de refrescarse.",
        category: "system",
      },
      {
        title: "Transferencia enviada",
        message: "Tu envío salió correctamente desde la billetera.",
        category: "transaction",
      },
      {
        title: "Conversión confirmada",
        message: "Ya tenés disponible el saldo convertido.",
        category: "conversion",
      },
    ];
    const pick = samples[notifications.length % samples.length];
    emitNotification(pick);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="Notificaciones"
        className={`relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-auria-ink transition hover:bg-auria-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest ${buttonClassName}`}
      >
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 0 1-6 0"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-auria-forest px-1 text-[10px] font-bold text-auria-lime"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          className={`absolute top-full z-40 mt-2 w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-3xl border border-auria-border bg-auria-card shadow-xl sm:w-96 ${panelAlignClassName}`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-auria-border px-4 py-3">
            <h2 className="shrink-0 text-sm font-bold whitespace-nowrap text-auria-ink lg:text-base">
              Notificaciones
            </h2>

            <div className="flex shrink-0 items-center gap-3">
              {enableTestTrigger && (
                <button
                  type="button"
                  onClick={handleSimulateIncoming}
                  className="cursor-pointer text-xs font-semibold whitespace-nowrap text-auria-muted transition hover:text-auria-ink lg:text-sm"
                >
                  + Simular
                </button>
              )}

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  className="cursor-pointer text-xs font-semibold whitespace-nowrap text-auria-forest transition hover:underline lg:text-sm"
                >
                  Marcar leídas
                </button>
              )}
            </div>
          </div>

          <div className="max-h-80 divide-y divide-auria-border overflow-y-auto">
            {isLoadingNotifications && notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-auria-muted">
                Cargando notificaciones…
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-auria-muted">
                No tenés notificaciones por ahora.
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void markAsRead(item.id)}
                  className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition hover:bg-auria-page ${
                    !item.read ? "bg-auria-lime-soft/35" : "bg-auria-card"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      !item.read ? "bg-auria-forest" : "bg-transparent"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    {item.createdAt && (
                      <p className="text-[11px] leading-none text-auria-muted">
                        {formatNotificationDate(item.createdAt)}
                      </p>
                    )}
                    <p className="mt-1 text-sm leading-snug font-bold text-auria-ink">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 leading-snug text-xs text-auria-muted">
                      {item.message}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
