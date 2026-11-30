import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button, Input } from "@/components/ui";
import {
  setNotificationsEnabled,
  useNotificationsStore,
} from "@/hooks/useNotifications";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, apiClient } from "@/services/apiClient";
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
      "Cada operación queda registrada en Actividad y muestra su pantalla de confirmación al completarse.",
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

  // Estado de límites de operación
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

  // Estado de cambio de contraseña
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

  const isFaqSectionOpen = openSections.faq || hash === "#faq";

  const initials = getInitials(user?.name);
  const displayName = user?.name?.trim().toUpperCase() || "USUARIO AURIA";
  const email = user?.email || "sin-correo@auriawallet.app";

  function toggleSection(section: ProfileSectionId) {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  function handleToggleNotifications() {
    setNotificationsEnabled(!notificationsEnabled);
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
    <div className="mx-auto flex w-full max-w-110 flex-col space-y-6 pb-8 lg:max-w-4xl lg:space-y-8 lg:pb-10">
      {/* Encabezado de pantalla */}
      <header className="space-y-4 border-b border-auria-border pb-5 lg:pb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[34px] lg:leading-tight">
          Mi cuenta
        </h1>

        <div className="flex items-center gap-3.5 lg:gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-auria-border bg-auria-card text-sm font-bold text-auria-forest lg:h-14 lg:w-14 lg:text-base">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-auria-ink lg:text-xl">
              {displayName}
            </p>
            <p className="truncate text-sm text-auria-muted lg:text-base">
              {email}
            </p>
          </div>
        </div>
      </header>

      {/* Secciones desplegables sin recuadro tipo tarjeta */}
      <div className="divide-y divide-auria-border border-y border-auria-border">
        {/* 1. Datos personales */}
        <section aria-labelledby="personal-data-heading" className="py-1">
          <button
            type="button"
            id="personal-data-heading"
            onClick={() => toggleSection("personal")}
            aria-expanded={openSections.personal}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:py-4"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink lg:text-lg">
                Datos personales
              </h2>
              <p className="text-xs text-auria-muted lg:text-sm">
                Nombre y correo asociado a tu billetera.
              </p>
            </div>
            <ChevronIcon expanded={openSections.personal} />
          </button>

          {openSections.personal && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              <div className="flex items-center justify-between gap-4 py-2.5 lg:py-3">
                <span className="text-xs text-auria-muted lg:text-sm">
                  Nombre
                </span>
                <span className="text-right text-sm font-semibold text-auria-ink lg:text-base">
                  {user?.name?.trim() || "Usuario Auria"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5 lg:py-3">
                <span className="text-xs text-auria-muted lg:text-sm">
                  Correo electrónico
                </span>
                <span className="truncate text-right text-sm font-semibold text-auria-ink lg:text-base">
                  {email}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* 2. Seguridad y sesión */}
        <section aria-labelledby="security-heading" className="py-1">
          <button
            type="button"
            id="security-heading"
            onClick={() => toggleSection("security")}
            aria-expanded={openSections.security}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:py-4"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink lg:text-lg">
                Seguridad y sesión
              </h2>
              <p className="text-xs text-auria-muted lg:text-sm">
                Estado de sesión y cambio de contraseña.
              </p>
            </div>
            <ChevronIcon expanded={openSections.security} />
          </button>

          {openSections.security && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              <div className="flex items-center justify-between gap-4 py-3 lg:py-3.5">
                <div>
                  <p className="text-sm font-semibold text-auria-ink lg:text-base">
                    Sesión activa
                  </p>
                  <p className="text-xs text-auria-muted lg:text-sm">
                    Autenticación verificada en AuriaWallet.
                  </p>
                </div>
                <span className="rounded-full bg-auria-lime-soft px-2.5 py-1 text-xs font-bold text-auria-forest">
                  Activa
                </span>
              </div>

              <div className="py-3 lg:py-3.5">
                <button
                  type="button"
                  onClick={handleTogglePasswordForm}
                  aria-expanded={isPasswordFormOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
                >
                  <div>
                    <p className="text-sm font-semibold text-auria-ink lg:text-base">
                      Cambiar contraseña
                    </p>
                    <p className="text-xs text-auria-muted lg:text-sm">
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
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold lg:text-sm"
                        onClick={handleTogglePasswordForm}
                        disabled={isUpdatingPassword}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold lg:text-sm"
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

        {/* 3. Preferencias y límites */}
        <section aria-labelledby="preferences-heading" className="py-1">
          <button
            type="button"
            id="preferences-heading"
            onClick={() => toggleSection("preferences")}
            aria-expanded={openSections.preferences}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:py-4"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink lg:text-lg">
                Preferencias y límites
              </h2>
              <p className="text-xs text-auria-muted lg:text-sm">
                Notificaciones y topes por moneda para tus operaciones.
              </p>
            </div>
            <ChevronIcon expanded={openSections.preferences} />
          </button>

          {openSections.preferences && (
            <div className="divide-y divide-auria-border/70 border-t border-auria-border/70 pb-3">
              {/* Toggle Notificaciones */}
              <div className="flex items-center justify-between gap-4 py-3.5 lg:py-4">
                <div>
                  <p className="text-sm font-semibold text-auria-ink lg:text-base">
                    Notificaciones
                  </p>
                  <p className="text-xs text-auria-muted lg:text-sm">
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

              {/* Límites de operación editables */}
              <div className="py-3.5 lg:py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-auria-ink lg:text-base">
                      Límites de operación
                    </p>
                    <p className="text-xs text-auria-muted lg:text-sm">
                      Ajustá el monto máximo por operación en ARS, USD y EUR.
                    </p>
                  </div>

                  {!isEditingLimits && (
                    <button
                      type="button"
                      onClick={handleOpenEditLimits}
                      className="shrink-0 cursor-pointer text-xs font-bold text-auria-forest transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:text-sm"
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
                          className="flex items-center justify-between gap-4 py-2 text-xs lg:text-sm"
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
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 lg:text-sm"
                      >
                        {limitsError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold lg:text-sm"
                        onClick={handleCancelEditLimits}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        className="min-h-10 rounded-xl px-4 text-xs font-semibold lg:text-sm"
                      >
                        Guardar límites
                      </Button>
                    </div>
                  </form>
                )}

                {limitsSavedMessage && !isEditingLimits && (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-auria-forest/25 bg-auria-lime-soft px-3.5 py-2 text-xs font-medium text-auria-forest lg:text-sm"
                  >
                    {limitsSavedMessage}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 4. Preguntas frecuentes (#faq) */}
        <section id="faq" aria-labelledby="faq-heading" className="py-1">
          <button
            type="button"
            id="faq-heading"
            onClick={() => toggleSection("faq")}
            aria-expanded={isFaqSectionOpen}
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left transition hover:text-auria-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:py-4"
          >
            <div>
              <h2 className="text-sm font-bold text-auria-ink lg:text-lg">
                Preguntas frecuentes
              </h2>
              <p className="text-xs text-auria-muted lg:text-sm">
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
                  <div key={item.id} className="py-3 lg:py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      aria-expanded={isOpen}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
                    >
                      <span className="text-xs font-semibold text-auria-ink lg:text-base">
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
                      <p className="mt-2 text-xs leading-relaxed text-auria-muted lg:text-sm">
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

      {/* Cerrar sesión solo abajo de todo */}
      <div className="pt-2">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 lg:justify-start lg:text-base"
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
    </div>
  );
}
