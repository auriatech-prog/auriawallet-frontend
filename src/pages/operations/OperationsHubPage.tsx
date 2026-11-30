import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Button, Card } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { ApiError } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode, WalletBalanceItem } from "@/types/wallet";
import { ExchangeRatesSection } from "../wallet/ExchangeRatesSection";

interface OperationOption {
  id: "add" | "send" | "convert";
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  badge: string;
  accentClass: string;
  icon: string;
}

const OPERATION_OPTIONS: OperationOption[] = [
  {
    id: "add",
    title: "Añadir dinero",
    description: "Ingresá saldo a tu billetera en ARS, USD o EUR.",
    ctaLabel: "Ingresar saldo",
    to: "/operations/add",
    badge: "Ingreso",
    accentClass: "bg-auria-lime/40 text-auria-forest",
    icon: "+",
  },
  {
    id: "send",
    title: "Enviar dinero",
    description: "Transferí saldo a otra cuenta o contacto de forma rápida.",
    ctaLabel: "Realizar envío",
    to: "/operations/send",
    badge: "Envío",
    accentClass: "bg-auria-forest text-auria-lime",
    icon: "↗",
  },
  {
    id: "convert",
    title: "Convertir dinero",
    description: "Cambiá entre monedas al instante con cotización visible.",
    ctaLabel: "Simular conversión",
    to: "/operations/convert",
    badge: "Conversión",
    accentClass: "bg-auria-cream text-auria-ink",
    icon: "⇄",
  },
];

const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  ARS: "Peso argentino",
  USD: "Dólar",
  EUR: "Euro",
};

function CurrencyFlag({
  currency,
  className = "h-7 w-7",
}: {
  currency: CurrencyCode;
  className?: string;
}) {
  if (currency === "USD") {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-auria-border/80 bg-white ${className}`}
      >
        <svg viewBox="0 0 28 28" className="h-full w-full">
          <rect width="28" height="28" fill="#ffffff" />
          <rect y="0" width="28" height="4" fill="#b22234" />
          <rect y="8" width="28" height="4" fill="#b22234" />
          <rect y="16" width="28" height="4" fill="#b22234" />
          <rect y="24" width="28" height="4" fill="#b22234" />
          <rect width="14" height="15" fill="#3c3b6e" />
          <circle cx="4.5" cy="4.5" r="1" fill="#ffffff" />
          <circle cx="9.5" cy="4.5" r="1" fill="#ffffff" />
          <circle cx="7" cy="8" r="1" fill="#ffffff" />
          <circle cx="4.5" cy="11.5" r="1" fill="#ffffff" />
          <circle cx="9.5" cy="11.5" r="1" fill="#ffffff" />
        </svg>
      </span>
    );
  }

  if (currency === "EUR") {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-auria-border/80 bg-[#003399] ${className}`}
      >
        <svg viewBox="0 0 28 28" className="h-full w-full">
          <rect width="28" height="28" fill="#003399" />
          <circle
            cx="14"
            cy="14"
            r="7.5"
            fill="none"
            stroke="#ffcc00"
            strokeWidth="1.2"
            strokeDasharray="1.5 2.4"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-auria-border/80 bg-[#74acdf] ${className}`}
    >
      <svg viewBox="0 0 28 28" className="h-full w-full">
        <rect width="28" height="28" fill="#74acdf" />
        <rect y="9.33" width="28" height="9.34" fill="#ffffff" />
        <circle
          cx="14"
          cy="14"
          r="2.6"
          fill="#f6b40e"
          stroke="#85340a"
          strokeWidth="0.6"
        />
      </svg>
    </span>
  );
}

function getBalancesError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos cargar tus saldos disponibles.";
  }

  if (error.status === 0) {
    return "Sin conexión con el servidor. Revisá tu internet.";
  }

  if (error.status === 401) {
    return "Tu sesión expiró. Volvé a iniciar sesión.";
  }

  return error.message || "No pudimos cargar tus saldos disponibles.";
}

function VisibilityToggleButton({
  areBalancesVisible,
  onToggle,
}: {
  areBalancesVisible: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={areBalancesVisible}
      aria-label={areBalancesVisible ? "Ocultar saldos" : "Mostrar saldos"}
      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-auria-muted transition hover:bg-auria-page hover:text-auria-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
    >
      {areBalancesVisible ? (
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ) : (
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a21.8 21.8 0 0 1-2.16 3.19" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          <path d="m1 1 22 22" />
        </svg>
      )}
    </button>
  );
}

export function OperationsHubPage() {
  const [balances, setBalances] = useState<WalletBalanceItem[] | null>(null);
  const [isLoadingBalances, setIsLoadingBalances] = useState(true);
  const [balancesError, setBalancesError] = useState<string | null>(null);
  const [areBalancesVisible, setAreBalancesVisible] = useState(true);

  const loadBalances = useCallback(async () => {
    setIsLoadingBalances(true);
    setBalancesError(null);

    try {
      const response = await walletService.getBalances();
      setBalances(response.balances);
    } catch (requestError) {
      setBalances(null);
      setBalancesError(getBalancesError(requestError));
    } finally {
      setIsLoadingBalances(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    walletService
      .getBalances()
      .then((response) => {
        if (!isActive) return;
        setBalances(response.balances);
        setBalancesError(null);
      })
      .catch((requestError: unknown) => {
        if (!isActive) return;
        setBalances(null);
        setBalancesError(getBalancesError(requestError));
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingBalances(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const balanceByCurrency = new Map(
    (balances ?? []).map((item) => [item.currency, item.amount]),
  );

  return (
    <div className="mx-auto w-full max-w-110 space-y-5 pb-2 lg:max-w-6xl lg:space-y-6">
      {/* Encabezado */}
      <section aria-labelledby="operations-heading" className="lg:pt-1">
        <h1
          id="operations-heading"
          className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[32px] lg:leading-tight"
        >
          Operaciones
        </h1>
      </section>

      {/* Vista mobile (< lg) sin cambios */}
      <div className="space-y-4 lg:hidden">
        <section
          aria-label="Tipos de operación disponibles"
          className="space-y-2.5"
        >
          {OPERATION_OPTIONS.map((option) => (
            <Link
              key={option.id}
              to={option.to}
              className="flex items-center justify-between gap-3 rounded-2xl border border-auria-border bg-auria-card p-3.5 text-auria-ink no-underline shadow-2xs transition hover:border-auria-forest/40"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold ${option.accentClass}`}
                >
                  {option.icon}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[15px] leading-snug font-bold text-auria-ink">
                      {option.title}
                    </p>
                    <span className="rounded-md bg-auria-cream px-2 py-0.5 text-[10px] font-semibold text-auria-muted">
                      {option.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-auria-muted">
                    {option.description}
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="shrink-0 text-lg font-bold text-auria-muted"
              >
                ›
              </span>
            </Link>
          ))}
        </section>

        <section aria-labelledby="mobile-operations-balances-heading">
          <Card className="space-y-3 rounded-2xl border border-auria-border bg-auria-card p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="mobile-operations-balances-heading"
                className="text-base font-bold text-auria-ink"
              >
                Tu disponibilidad para operar
              </h2>
              <VisibilityToggleButton
                areBalancesVisible={areBalancesVisible}
                onToggle={() => setAreBalancesVisible((prev) => !prev)}
              />
            </div>

            {isLoadingBalances ? (
              <div
                className="space-y-2"
                role="status"
                aria-busy="true"
                aria-label="Cargando saldos disponibles"
              >
                {SUPPORTED_CURRENCIES.map((currency) => (
                  <div
                    key={currency}
                    className="h-13 animate-pulse rounded-xl border border-auria-border bg-auria-page/60"
                  />
                ))}
              </div>
            ) : balancesError ? (
              <div
                role="alert"
                aria-live="polite"
                className="space-y-2 rounded-xl border border-auria-border bg-auria-page/50 p-3"
              >
                <p className="text-xs text-auria-muted">{balancesError}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-8 rounded-xl px-3.5 text-xs font-semibold"
                  onClick={() => void loadBalances()}
                >
                  Reintentar
                </Button>
              </div>
            ) : (
              <ul
                aria-label="Saldos disponibles por moneda"
                className="space-y-2"
              >
                {SUPPORTED_CURRENCIES.map((currency) => {
                  const amount = balanceByCurrency.get(currency) ?? null;

                  return (
                    <li
                      key={currency}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-auria-border bg-auria-page/55 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CurrencyFlag currency={currency} className="h-7 w-7" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-auria-ink">
                            {currency}
                          </p>
                          <p className="truncate text-[11px] text-auria-muted">
                            {CURRENCY_LABELS[currency]}
                          </p>
                        </div>
                      </div>

                      <p className="shrink-0 text-sm font-bold text-auria-ink tabular-nums">
                        {amount === null
                          ? "—"
                          : areBalancesVisible
                            ? formatCurrencyAmount(amount, currency)
                            : "••••••"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="border-t border-auria-border pt-2.5">
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-auria-forest no-underline transition hover:underline"
              >
                <span>Ir al historial de transacciones</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Card>
        </section>
      </div>

      {/* Vista desktop (lg:) */}
      <div className="hidden space-y-6 lg:block">
        <section
          aria-label="Tipos de operación disponibles"
          className="grid grid-cols-3 items-stretch gap-5"
        >
          {OPERATION_OPTIONS.map((option) => (
            <Link
              key={option.id}
              to={option.to}
              className="group block rounded-3xl no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
            >
              <Card className="flex h-full flex-col items-start justify-between gap-3 rounded-3xl border border-auria-border bg-auria-card p-5 shadow-2xs transition duration-150 hover:-translate-y-0.5 hover:border-auria-forest/40 hover:bg-white hover:shadow-md">
                <div className="flex w-full flex-col items-start gap-3.5">
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold ${option.accentClass}`}
                    >
                      {option.icon}
                    </span>

                    <span className="shrink-0 rounded-full bg-auria-cream px-2.5 py-0.5 text-[11px] font-semibold text-auria-muted">
                      {option.badge}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-lg leading-snug font-bold text-auria-ink">
                      {option.title}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-auria-muted">
                      {option.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex w-full items-center justify-between gap-1 border-t border-auria-border pt-3">
                  <span className="text-xs font-bold text-auria-forest transition group-hover:underline">
                    {option.ctaLabel}
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold text-auria-forest transition-transform group-hover:translate-x-0.5"
                  >
                    ›
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </section>

        <div className="grid grid-cols-12 items-start gap-6">
          <section
            aria-labelledby="operations-balances-heading"
            className="col-span-6 space-y-3"
          >
            <div className="flex min-h-7 items-center justify-between gap-2">
              <h2
                id="operations-balances-heading"
                className="text-lg font-bold text-auria-ink"
              >
                Tu disponibilidad para operar
              </h2>

              <VisibilityToggleButton
                areBalancesVisible={areBalancesVisible}
                onToggle={() => setAreBalancesVisible((prev) => !prev)}
              />
            </div>

            {isLoadingBalances ? (
              <div
                className="space-y-2.5"
                role="status"
                aria-busy="true"
                aria-label="Cargando saldos disponibles"
              >
                {SUPPORTED_CURRENCIES.map((currency) => (
                  <div
                    key={currency}
                    className="h-14 animate-pulse rounded-2xl border border-auria-border bg-auria-card/60"
                  />
                ))}
              </div>
            ) : balancesError ? (
              <div
                role="alert"
                aria-live="polite"
                className="space-y-2 rounded-2xl border border-auria-border bg-transparent p-3.5"
              >
                <p className="text-xs text-auria-muted">{balancesError}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-8 rounded-xl px-3.5 text-xs font-semibold"
                  onClick={() => void loadBalances()}
                >
                  Reintentar
                </Button>
              </div>
            ) : (
              <ul
                aria-label="Saldos disponibles por moneda"
                className="space-y-2.5"
              >
                {SUPPORTED_CURRENCIES.map((currency) => {
                  const amount = balanceByCurrency.get(currency) ?? null;

                  return (
                    <li
                      key={currency}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-auria-border bg-transparent px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <CurrencyFlag currency={currency} className="h-8 w-8" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-auria-ink">
                            {currency}
                          </p>
                          <p className="truncate text-xs text-auria-muted">
                            {CURRENCY_LABELS[currency]}
                          </p>
                        </div>
                      </div>

                      <p className="shrink-0 text-base font-bold text-auria-ink tabular-nums">
                        {amount === null
                          ? "—"
                          : areBalancesVisible
                            ? formatCurrencyAmount(amount, currency)
                            : "••••••"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="pt-1">
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-auria-forest no-underline transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
              >
                <span>Ir al historial de transacciones</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>

          <div className="col-span-6">
            <ExchangeRatesSection />
          </div>
        </div>
      </div>
    </div>
  );
}
