import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button, Card, Input } from "@/components/ui";
import {
  setNotificationsEnabled,
  useNotificationsStore,
} from "@/hooks/useNotifications";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, apiClient } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

type ProfileSectionId = "personal" | "security" | "preferences" | "faq";

type OperationLimits = Record<CurrencyCode, number>;

interface ChangePasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface ChangePasswordErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
  general?: string;
}

const LIMITS_STORAGE_KEY = "auria_wallet_operation_limits";

const DEFAULT_OPERATION_LIMITS: OperationLimits = {
  ARS: 2500000,
  USD: 5000,
  EUR: 4500,
};

const FAQ_ITEMS = [
  {
    id: "currencies",
    question: "¿Qué monedas puedo operar en AuriaWallet?",
    answer:
      "Podés consultar saldos y operar en USD, EUR y ARS desde tu billetera.",
  },
  {
    id: "conversions",
    question: "¿Cómo funcionan las conversiones y cotizaciones?",
    answer:
      "Las cotizaciones se muestran en tiempo real en la pantalla de inicio y operaciones, con el cálculo de monto y comisión antes de confirmar.",
  },
  {
    id: "limits",
    question: "¿Cómo funcionan los límites por operación?",
    answer:
      "Podés ajustar tus topes por divisa en Preferencias y límites para validar montos antes de enviar o convertir.",
  },
  {
    id: "receipts",
    question: "¿Dónde veo mis movimientos y comprobantes?",
    answer:
      "Cada operación queda registrada en Movimientos y muestra su pantalla de confirmación al completarse.",
  },
];

const DESKTOP_CARDS: {
  id: ProfileSectionId;
  title: string;
  description: string;
}[] = [
  {
    id: "personal",
    title: "Datos personales",
    description: "Nombre, correo y alias asociado a tu billetera.",
  },
  {
    id: "security",
    title: "Seguridad y sesión",
    description: "Estado de sesión y cambio de contraseña.",
  },
  {
    id: "preferences",
    title: "Preferencias y límites",
    description: "Notificaciones y topes por moneda para tus operaciones.",
  },
  {
    id: "faq",
    title: "Preguntas frecuentes",
    description: "Respuestas rápidas sobre saldos, cotizaciones y movimientos.",
  },
];

function getInitials(name?: string): string {
  if (!name) return "AW";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStoredLimits(): OperationLimits {
  try {
    const raw = localStorage.getItem(LIMITS_STORAGE_KEY);
    if (!raw) return DEFAULT_OPERATION_LIMITS;
    const parsed = JSON.parse(raw) as Partial<OperationLimits>;
    return {
      ARS:
        typeof parsed.ARS === "number" && parsed.ARS > 0
          ? parsed.ARS
          : DEFAULT_OPERATION_LIMITS.ARS,
      USD:
        typeof parsed.USD === "number" && parsed.USD > 0
          ? parsed.USD
          : DEFAULT_OPERATION_LIMITS.USD,
      EUR:
        typeof parsed.EUR === "number" && parsed.EUR > 0
          ? parsed.EUR
          : DEFAULT_OPERATION_LIMITS.EUR,
    };
  } catch {
    return DEFAULT_OPERATION_LIMITS;
  }
}

function formatLimitNumber(value: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function validateNewPassword(password: string): string | undefined {
  if (!password) return "Ingresá una nueva contraseña.";
  if (password.length < 8) return "Usá al menos 8 caracteres.";
  if (!/[A-Z]/.test(password)) return "Incluí al menos una letra mayúscula.";
  if (!/[0-9]/.test(password)) return "Incluí al menos un número.";
  return undefined;
}

function getPasswordChangeError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos actualizar la contraseña. Intentá nuevamente.";
  }
  if (error.status === 0) {
    return "Sin conexión con el servidor. Revisá tu red e intentá de nuevo.";
  }
  if (error.status === 400 || error.status === 401) {
    return "La contraseña actual no es correcta o los datos no son válidos.";
  }
  return (
    error.message || "No pudimos actualizar la contraseña. Intentá nuevamente."
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`h-5 w-5 shrink-0 text-auria-muted transition-transform duration-200 ${
        expanded ? "rotate-180 text-auria-forest" : ""
      }`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DesktopSectionIcon({ section }: { section: ProfileSectionId }) {
  if (section === "personal") {
    return (
      <svg
        className="h-5 w-5 text-auria-forest"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <path
          d="M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (section === "security") {
    return (
      <svg
        className="h-5 w-5 text-auria-forest"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path
          d="M8 11V7a4 4 0 0 1 8 0v4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (section === "preferences") {
    return (
      <svg
        className="h-5 w-5 text-auria-forest"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <path
          d="M4 6h16M4 12h16M4 18h16M8 6v.01M16 12v.01M11 18v.01"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      className="h-5 w-5 text-auria-forest"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path
        d="M9.5 9a2.5 2.5 0 0 1 4.7 1.1c0 1.7-2.2 2.2-2.2 3.9M12 17h.01"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { notificationsEnabled } = useNotificationsStore();

  const [openSections, setOpenSections] = useState<
    Record<ProfileSectionId, boolean>
  >(() => ({
    personal: false,
    security: false,
    preferences: false,
    faq: typeof window !== "undefined" && window.location.hash === "#faq",
  }));

  const [desktopExpandedCard, setDesktopExpandedCard] =
    useState<ProfileSectionId | null>(() =>
      typeof window !== "undefined" && window.location.hash === "#faq"
        ? "faq"
        : null,
    );

  const [alias, setAlias] = useState<string>("");
  const [isLoadingAlias, setIsLoadingAlias] = useState<boolean>(true);

  const [savedLimits, setSavedLimits] = useState<OperationLimits>(() =>
    getStoredLimits(),
  );
  const [isEditingLimits, setIsEditingLimits] = useState(false);
  const [draftLimits, setDraftLimits] = useState<Record<CurrencyCode, string>>(
    () => {
      const initial = getStoredLimits();
      return {
        ARS: String(initial.ARS),
        USD: String(initial.USD),
        EUR: String(initial.EUR),
      };
    },
  );
  const [limitsError, setLimitsError] = useState<string | null>(null);
  const [limitsSavedMessage, setLimitsSavedMessage] = useState<string | null>(
    null,
  );

  const [isPasswordFormOpen, setIsPasswordFormOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState<ChangePasswordForm>({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<ChangePasswordErrors>(
    {},
  );
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;

    walletService
      .getAlias()
      .then((response) => {
        if (!isActive) return;
        setAlias(response.alias?.trim() || "");
      })
      .catch(() => {
        if (!isActive) return;
        setAlias("");
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingAlias(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const isFaqSectionOpen = openSections.faq || hash === "#faq";

  const initials = getInitials(user?.name);
  const displayName = user?.name?.trim().toUpperCase() || "USUARIO AURIA";
  const email = user?.email || "sin-correo@auriawallet.app";

  function toggleSection(section: ProfileSectionId) {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  function toggleDesktopCard(section: ProfileSectionId) {
    setDesktopExpandedCard((prev) => (prev === section ? null : section));
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  function handleToggleNotifications() {
    void setNotificationsEnabled(!notificationsEnabled);
  }

  function handleOpenEditLimits() {
    setDraftLimits({
      ARS: String(savedLimits.ARS),
      USD: String(savedLimits.USD),
      EUR: String(savedLimits.EUR),
    });
    setLimitsError(null);
    setLimitsSavedMessage(null);
    setIsEditingLimits(true);
  }

  function handleCancelEditLimits() {
    setDraftLimits({
      ARS: String(savedLimits.ARS),
      USD: String(savedLimits.USD),
      EUR: String(savedLimits.EUR),
    });
    setLimitsError(null);
    setIsEditingLimits(false);
  }

  function handleSaveLimitsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLimitsError(null);
    setLimitsSavedMessage(null);

    const parsedArs = Number(draftLimits.ARS.replace(",", "."));
    const parsedUsd = Number(draftLimits.USD.replace(",", "."));
    const parsedEur = Number(draftLimits.EUR.replace(",", "."));

    if (
      !Number.isFinite(parsedArs) ||
      parsedArs <= 0 ||
      !Number.isFinite(parsedUsd) ||
      parsedUsd <= 0 ||
      !Number.isFinite(parsedEur) ||
      parsedEur <= 0
    ) {
      setLimitsError("Ingresá un límite mayor a 0 para ARS, USD y EUR.");
      return;
    }

    const nextLimits: OperationLimits = {
      ARS: parsedArs,
      USD: parsedUsd,
      EUR: parsedEur,
    };

    setSavedLimits(nextLimits);
    try {
      localStorage.setItem(LIMITS_STORAGE_KEY, JSON.stringify(nextLimits));
    } catch {
      // Ignorar errores de almacenamiento en modo privado
    }

    setIsEditingLimits(false);
    setLimitsSavedMessage("Límites de operación actualizados.");
  }

  function handleTogglePasswordForm() {
    setIsPasswordFormOpen((prev) => !prev);
    setPasswordErrors({});
    setPasswordSuccess(null);
  }

  async function handleChangePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordSuccess(null);

    const nextErrors: ChangePasswordErrors = {};
    if (!passwordForm.currentPassword) {
      nextErrors.currentPassword = "Ingresá tu contraseña actual.";
    }

    const newPwdError = validateNewPassword(passwordForm.newPassword);
    if (newPwdError) {
      nextErrors.newPassword = newPwdError;
    } else if (passwordForm.currentPassword === passwordForm.newPassword) {
      nextErrors.newPassword =
        "La nueva contraseña debe ser distinta a la actual.";
    }

    if (!passwordForm.confirmPassword) {
      nextErrors.confirmPassword = "Confirmá tu nueva contraseña.";
    } else if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      nextErrors.confirmPassword = "Las contraseñas no coinciden.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      return;
    }

    setIsUpdatingPassword(true);
    setPasswordErrors({});

    try {
      await apiClient.patch("/api/auth/change-password", {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });

      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      setPasswordSuccess("Contraseña actualizada correctamente.");
    } catch (error) {
      setPasswordErrors({ general: getPasswordChangeError(error) });
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-110 flex-col space-y-6 pb-8 lg:max-w-none lg:space-y-7 lg:pb-10">
      <header className="space-y-4 border-b border-auria-border pb-5 lg:space-y-0 lg:border-b-0 lg:pt-1 lg:pb-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[34px] lg:leading-tight">
          Mi cuenta
        </h1>

        <div className="flex items-center gap-3.5 lg:hidden">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-auria-border bg-auria-card text-sm font-bold text-auria-forest">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-auria-ink">
              {displayName}
            </p>
            <p className="truncate text-sm text-auria-muted">{email}</p>
          </div>
        </div>
      </header>

      <div className="divide-y divide-auria-border border-y border-auria-border lg:hidden">
        <section aria-labelledby="personal-data-heading" className="py-1">
          <button
            type="button"
            id="personal-data-heading"
            onClick={() => toggleSection("personal")}
            aria-expanded={openSections.personal}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink">
                Datos personales
              </h2>
              <p className="text-xs text-auria-muted">
                Nombre, correo y alias asociado a tu billetera.
              </p>
            </div>
            <ChevronIcon expanded={openSections.personal} />
          </button>

          {openSections.personal && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-xs text-auria-muted">Nombre</span>
                <span className="text-right text-sm font-semibold text-auria-ink">
                  {user?.name?.trim() || "Usuario Auria"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-xs text-auria-muted">
                  Correo electrónico
                </span>
                <span className="truncate text-right text-sm font-semibold text-auria-ink">
                  {email}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-xs text-auria-muted">Alias</span>
                <span className="text-right text-sm font-semibold text-auria-ink">
                  {isLoadingAlias ? "Cargando…" : alias || "—"}
                </span>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="security-heading" className="py-1">
          <button
            type="button"
            id="security-heading"
            onClick={() => toggleSection("security")}
            aria-expanded={openSections.security}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink">
                Seguridad y sesión
              </h2>
              <p className="text-xs text-auria-muted">
                Estado de sesión y cambio de contraseña.
              </p>
            </div>
            <ChevronIcon expanded={openSections.security} />
          </button>

          {openSections.security && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-xs text-auria-muted">
                  Estado de sesión
                </span>
                <span className="text-right text-sm font-semibold text-auria-forest">
                  Sesión activa
                </span>
              </div>

              <div className="py-3">
                <button
                  type="button"
                  onClick={handleTogglePasswordForm}
                  aria-expanded={isPasswordFormOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
                >
                  <div>
                    <p className="text-sm font-semibold text-auria-ink">
                      Cambiar contraseña
                    </p>
                    <p className="text-xs text-auria-muted">
                      Actualizá tu clave de acceso.
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="text-base font-bold text-auria-muted"
                  >
                    {isPasswordFormOpen ? "−" : "+"}
                  </span>
                </button>

                {isPasswordFormOpen && (
                  <form
                    onSubmit={(event) => void handleChangePasswordSubmit(event)}
                    noValidate
                    className="mt-4 space-y-3.5 border-t border-auria-border/70 pt-4"
                  >
                    <Input
                      label="Contraseña actual"
                      type="password"
                      id="current-password"
                      autoComplete="current-password"
                      placeholder="Ingresá tu contraseña actual"
                      value={passwordForm.currentPassword}
                      onChange={(e) => {
                        setPasswordForm((prev) => ({
                          ...prev,
                          currentPassword: e.target.value,
                        }));
                        setPasswordErrors((prev) => ({
                          ...prev,
                          currentPassword: undefined,
                          general: undefined,
                        }));
                      }}
                      error={passwordErrors.currentPassword}
                      disabled={isUpdatingPassword}
                      required
                    />

                    <Input
                      label="Nueva contraseña"
                      type="password"
                      id="new-password"
                      autoComplete="new-password"
                      placeholder="Creá una nueva contraseña"
                      description="Al menos 8 caracteres, una mayúscula y un número."
                      value={passwordForm.newPassword}
                      onChange={(e) => {
                        setPasswordForm((prev) => ({
                          ...prev,
                          newPassword: e.target.value,
                        }));
                        setPasswordErrors((prev) => ({
                          ...prev,
                          newPassword: undefined,
                          general: undefined,
                        }));
                      }}
                      error={passwordErrors.newPassword}
                      disabled={isUpdatingPassword}
                      required
                    />

                    <Input
                      label="Confirmar nueva contraseña"
                      type="password"
                      id="confirm-new-password"
                      autoComplete="new-password"
                      placeholder="Repetí tu nueva contraseña"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => {
                        setPasswordForm((prev) => ({
                          ...prev,
                          confirmPassword: e.target.value,
                        }));
                        setPasswordErrors((prev) => ({
                          ...prev,
                          confirmPassword: undefined,
                          general: undefined,
                        }));
                      }}
                      error={passwordErrors.confirmPassword}
                      disabled={isUpdatingPassword}
                      required
                    />

                    {passwordErrors.general && (
                      <p
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                      >
                        {passwordErrors.general}
                      </p>
                    )}

                    {passwordSuccess && (
                      <p
                        role="status"
                        className="rounded-xl border border-auria-forest/25 bg-auria-lime-soft px-3.5 py-2.5 text-sm font-medium text-auria-forest"
                      >
                        {passwordSuccess}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold"
                        onClick={handleTogglePasswordForm}
                        disabled={isUpdatingPassword}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold"
                        isLoading={isUpdatingPassword}
                      >
                        {isUpdatingPassword
                          ? "Guardando…"
                          : "Guardar contraseña"}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="preferences-heading" className="py-1">
          <button
            type="button"
            id="preferences-heading"
            onClick={() => toggleSection("preferences")}
            aria-expanded={openSections.preferences}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink">
                Preferencias y límites
              </h2>
              <p className="text-xs text-auria-muted">
                Notificaciones y topes por moneda para tus operaciones.
              </p>
            </div>
            <ChevronIcon expanded={openSections.preferences} />
          </button>

          {openSections.preferences && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              <div className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-auria-ink">
                    Notificaciones
                  </p>
                  <p className="text-xs text-auria-muted">
                    {notificationsEnabled
                      ? "Activadas: recibís alertas en la campanita."
                      : "Desactivadas: las alertas en tiempo real están pausadas."}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  aria-label="Activar o desactivar notificaciones"
                  onClick={handleToggleNotifications}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest ${
                    notificationsEnabled ? "bg-auria-forest" : "bg-auria-border"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      notificationsEnabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-auria-ink">
                      Límites de operación
                    </p>
                    <p className="text-xs text-auria-muted">
                      Ajustá el monto máximo por operación en ARS, USD y EUR.
                    </p>
                  </div>

                  {!isEditingLimits && (
                    <button
                      type="button"
                      onClick={handleOpenEditLimits}
                      className="shrink-0 cursor-pointer text-xs font-bold text-auria-forest transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
                    >
                      Editar límites
                    </button>
                  )}
                </div>

                {!isEditingLimits ? (
                  <div className="mt-3 divide-y divide-auria-border/50 border-t border-auria-border/50">
                    {(["ARS", "USD", "EUR"] as CurrencyCode[]).map(
                      (currency) => (
                        <div
                          key={currency}
                          className="flex items-center justify-between gap-4 py-2 text-xs"
                        >
                          <span className="font-semibold text-auria-muted">
                            {currency}
                          </span>
                          <span className="font-bold text-auria-ink tabular-nums">
                            {formatLimitNumber(savedLimits[currency], currency)}
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveLimitsSubmit}
                    noValidate
                    className="mt-4 space-y-3.5 border-t border-auria-border/70 pt-4"
                  >
                    {(["ARS", "USD", "EUR"] as CurrencyCode[]).map(
                      (currency) => (
                        <Input
                          key={currency}
                          label={`Límite máximo (${currency})`}
                          type="number"
                          step="any"
                          min="0.01"
                          id={`limit-${currency.toLowerCase()}`}
                          value={draftLimits[currency]}
                          onChange={(e) => {
                            const nextValue = e.target.value;
                            setDraftLimits((prev) => ({
                              ...prev,
                              [currency]: nextValue,
                            }));
                            setLimitsError(null);
                            setLimitsSavedMessage(null);
                          }}
                          required
                        />
                      ),
                    )}

                    {limitsError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                      >
                        {limitsError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold"
                        onClick={handleCancelEditLimits}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold"
                      >
                        Guardar límites
                      </Button>
                    </div>
                  </form>
                )}

                {limitsSavedMessage && !isEditingLimits && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-auria-forest/25 bg-auria-lime-soft px-3.5 py-2 text-xs font-medium text-auria-forest"
                  >
                    {limitsSavedMessage}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="py-1">
          <button
            type="button"
            id="faq-heading"
            onClick={() => toggleSection("faq")}
            aria-expanded={isFaqSectionOpen}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink">
                Preguntas frecuentes
              </h2>
              <p className="text-xs text-auria-muted">
                Respuestas rápidas sobre saldos, cotizaciones y movimientos.
              </p>
            </div>
            <ChevronIcon expanded={isFaqSectionOpen} />
          </button>

          {isFaqSectionOpen && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      aria-expanded={isOpen}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
                    >
                      <span className="text-xs font-semibold text-auria-ink">
                        {item.question}
                      </span>
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-sm font-bold text-auria-muted"
                      >
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs leading-relaxed text-auria-muted">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="pt-2 lg:hidden">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          <svg
            className="h-5 w-5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path
              d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Cerrar sesión</span>
        </button>
      </div>

      <div className="hidden space-y-6 lg:block">
        <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
          {DESKTOP_CARDS.map((card) => {
            const isExpanded = desktopExpandedCard === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => toggleDesktopCard(card.id)}
                aria-expanded={isExpanded}
                className={`group flex cursor-pointer flex-col justify-between rounded-3xl border bg-auria-card p-6 text-left shadow-2xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest ${
                  isExpanded
                    ? "border-auria-forest ring-1 ring-auria-forest/20"
                    : "border-auria-border hover:border-auria-forest/40"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <ChevronIcon expanded={isExpanded} />
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-auria-lime-soft">
                    <DesktopSectionIcon section={card.id} />
                  </span>
                </div>

                <div className="mt-5">
                  <h2 className="text-lg font-bold text-auria-ink group-hover:text-auria-forest">
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-auria-muted">
                    {card.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {desktopExpandedCard === "personal" && (
          <Card className="rounded-3xl border border-auria-border bg-auria-card p-7 shadow-2xs">
            <h3 className="text-lg font-bold text-auria-ink">
              Datos personales
            </h3>
            <div className="mt-4 divide-y divide-auria-border/70 border-t border-auria-border/70">
              <div className="flex items-center justify-between gap-4 py-3.5 text-base">
                <span className="text-auria-muted">Nombre</span>
                <span className="font-semibold text-auria-ink">
                  {user?.name?.trim() || "Usuario Auria"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5 text-base">
                <span className="text-auria-muted">Correo electrónico</span>
                <span className="font-semibold text-auria-ink">{email}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5 text-base">
                <span className="text-auria-muted">Alias</span>
                <span className="font-semibold text-auria-ink">
                  {isLoadingAlias ? "Cargando…" : alias || "—"}
                </span>
              </div>
            </div>
          </Card>
        )}

        {desktopExpandedCard === "security" && (
          <Card className="space-y-4 rounded-3xl border border-auria-border bg-auria-card p-7 shadow-2xs">
            <div>
              <h3 className="text-lg font-bold text-auria-ink">
                Seguridad y sesión
              </h3>
              <p className="text-sm text-auria-muted">
                Autenticación verificada en AuriaWallet.
              </p>
            </div>

            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70">
              <div className="flex items-center justify-between gap-4 py-3.5 text-base">
                <span className="text-auria-muted">Estado de sesión</span>
                <span className="inline-flex min-w-44 justify-center px-4 font-semibold text-auria-forest">
                  Sesión activa
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3.5 text-base">
                <span className="text-auria-muted">Contraseña</span>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-10 rounded-xl px-4 text-sm font-semibold"
                  onClick={handleTogglePasswordForm}
                >
                  {isPasswordFormOpen
                    ? "Ocultar formulario"
                    : "Cambiar contraseña"}
                </Button>
              </div>
            </div>

            {isPasswordFormOpen && (
              <form
                onSubmit={(event) => void handleChangePasswordSubmit(event)}
                noValidate
                className="max-w-xl space-y-4 border-t border-auria-border/70 pt-5"
              >
                <Input
                  label="Contraseña actual"
                  type="password"
                  id="desktop-current-password"
                  autoComplete="current-password"
                  placeholder="Ingresá tu contraseña actual"
                  value={passwordForm.currentPassword}
                  onChange={(e) => {
                    setPasswordForm((prev) => ({
                      ...prev,
                      currentPassword: e.target.value,
                    }));
                    setPasswordErrors((prev) => ({
                      ...prev,
                      currentPassword: undefined,
                      general: undefined,
                    }));
                  }}
                  error={passwordErrors.currentPassword}
                  disabled={isUpdatingPassword}
                  required
                />

                <Input
                  label="Nueva contraseña"
                  type="password"
                  id="desktop-new-password"
                  autoComplete="new-password"
                  placeholder="Creá una nueva contraseña"
                  description="Al menos 8 caracteres, una mayúscula y un número."
                  value={passwordForm.newPassword}
                  onChange={(e) => {
                    setPasswordForm((prev) => ({
                      ...prev,
                      newPassword: e.target.value,
                    }));
                    setPasswordErrors((prev) => ({
                      ...prev,
                      newPassword: undefined,
                      general: undefined,
                    }));
                  }}
                  error={passwordErrors.newPassword}
                  disabled={isUpdatingPassword}
                  required
                />

                <Input
                  label="Confirmar nueva contraseña"
                  type="password"
                  id="desktop-confirm-new-password"
                  autoComplete="new-password"
                  placeholder="Repetí tu nueva contraseña"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => {
                    setPasswordForm((prev) => ({
                      ...prev,
                      confirmPassword: e.target.value,
                    }));
                    setPasswordErrors((prev) => ({
                      ...prev,
                      confirmPassword: undefined,
                      general: undefined,
                    }));
                  }}
                  error={passwordErrors.confirmPassword}
                  disabled={isUpdatingPassword}
                  required
                />

                {passwordErrors.general && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                  >
                    {passwordErrors.general}
                  </p>
                )}

                {passwordSuccess && (
                  <p
                    role="status"
                    className="rounded-xl border border-auria-forest/25 bg-auria-lime-soft px-3.5 py-2.5 text-sm font-medium text-auria-forest"
                  >
                    {passwordSuccess}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-10 rounded-xl px-4 text-sm font-semibold"
                    onClick={handleTogglePasswordForm}
                    disabled={isUpdatingPassword}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className="min-h-10 rounded-xl px-4 text-sm font-semibold"
                    isLoading={isUpdatingPassword}
                  >
                    {isUpdatingPassword ? "Guardando…" : "Guardar contraseña"}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        )}

        {desktopExpandedCard === "preferences" && (
          <Card className="space-y-5 rounded-3xl border border-auria-border bg-auria-card p-7 shadow-2xs">
            <div className="flex items-center justify-between gap-4 border-b border-auria-border/70 pb-4">
              <div>
                <h3 className="text-lg font-bold text-auria-ink">
                  Notificaciones
                </h3>
                <p className="text-sm text-auria-muted">
                  {notificationsEnabled
                    ? "Activadas: recibís alertas en la campanita."
                    : "Desactivadas: las alertas en tiempo real están pausadas."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                aria-label="Activar o desactivar notificaciones"
                onClick={handleToggleNotifications}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest ${
                  notificationsEnabled ? "bg-auria-forest" : "bg-auria-border"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    notificationsEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-auria-ink">
                    Límites de operación
                  </h3>
                  <p className="text-sm text-auria-muted">
                    Tope máximo por operación en ARS, USD y EUR.
                  </p>
                </div>
                {!isEditingLimits && (
                  <button
                    type="button"
                    onClick={handleOpenEditLimits}
                    className="cursor-pointer text-sm font-bold text-auria-forest hover:underline"
                  >
                    Editar límites
                  </button>
                )}
              </div>

              {!isEditingLimits ? (
                <div className="mt-4 grid grid-cols-3 gap-4">
                  {(["ARS", "USD", "EUR"] as CurrencyCode[]).map((currency) => (
                    <div
                      key={currency}
                      className="rounded-2xl border border-auria-border bg-auria-page px-4 py-3"
                    >
                      <span className="text-xs font-semibold text-auria-muted">
                        {currency}
                      </span>
                      <p className="mt-1 text-base font-bold text-auria-ink tabular-nums">
                        {formatLimitNumber(savedLimits[currency], currency)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={handleSaveLimitsSubmit}
                  noValidate
                  className="mt-4 max-w-xl space-y-4 border-t border-auria-border/70 pt-4"
                >
                  {(["ARS", "USD", "EUR"] as CurrencyCode[]).map((currency) => (
                    <Input
                      key={currency}
                      label={`Límite máximo (${currency})`}
                      type="number"
                      step="any"
                      min="0.01"
                      id={`desktop-limit-${currency.toLowerCase()}`}
                      value={draftLimits[currency]}
                      onChange={(e) => {
                        const nextValue = e.target.value;
                        setDraftLimits((prev) => ({
                          ...prev,
                          [currency]: nextValue,
                        }));
                        setLimitsError(null);
                        setLimitsSavedMessage(null);
                      }}
                      required
                    />
                  ))}

                  {limitsError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                    >
                      {limitsError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-10 rounded-xl px-4 text-sm font-semibold"
                      onClick={handleCancelEditLimits}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      className="min-h-10 rounded-xl px-4 text-sm font-semibold"
                    >
                      Guardar límites
                    </Button>
                  </div>
                </form>
              )}

              {limitsSavedMessage && !isEditingLimits && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-auria-forest/25 bg-auria-lime-soft px-3.5 py-2 text-sm font-medium text-auria-forest"
                >
                  {limitsSavedMessage}
                </p>
              )}
            </div>
          </Card>
        )}

        {desktopExpandedCard === "faq" && (
          <Card className="rounded-3xl border border-auria-border bg-auria-card p-7 shadow-2xs">
            <h3 className="text-lg font-bold text-auria-ink">
              Preguntas frecuentes
            </h3>
            <div className="mt-3 divide-y divide-auria-border/70 border-t border-auria-border/70">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      aria-expanded={isOpen}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
                    >
                      <span className="text-base font-semibold text-auria-ink">
                        {item.question}
                      </span>
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-base font-bold text-auria-muted"
                      >
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-sm leading-relaxed text-auria-muted">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
