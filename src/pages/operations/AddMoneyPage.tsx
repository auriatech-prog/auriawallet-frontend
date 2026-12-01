import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, Input } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { useAuth } from "@/hooks/useAuth";
import { apiClient } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

const CURRENCY_LIST: CurrencyCode[] = [...SUPPORTED_CURRENCIES];
const LIMITS_STORAGE_KEY = "auria_wallet_operation_limits";

const DEFAULT_OPERATION_LIMITS: Record<CurrencyCode, number> = {
  ARS: 2500000,
  USD: 5000,
  EUR: 4500,
};

const DEPOSIT_METHODS = [
  {
    value: "Transferencia bancaria",
    label: "Transferencia bancaria",
    hint: "Compartí tu alias o correo de cuenta Auria para recibir ingresos o confirmá el depósito en tu billetera.",
  },
  {
    value: "Depósito",
    label: "Depósito",
    hint: "Presentá el código de depósito en efectivo en cualquier punto habilitado.",
  },
] as const;

const QUICK_AMOUNTS_BY_CURRENCY: Record<CurrencyCode, number[]> = {
  ARS: [10000, 25000, 50000, 100000],
  USD: [50, 100, 250, 500],
  EUR: [50, 100, 250, 500],
};

const SIMULATED_DEPOSIT_CODE = "AUR-8492-5104";

interface WalletAliasResponse {
  alias?: string;
}

function getStoredLimit(currency: CurrencyCode): number {
  try {
    const raw = localStorage.getItem(LIMITS_STORAGE_KEY);
    if (!raw) return DEFAULT_OPERATION_LIMITS[currency];
    const parsed = JSON.parse(raw) as Partial<Record<CurrencyCode, number>>;
    const val = parsed[currency];
    return typeof val === "number" && Number.isFinite(val) && val > 0
      ? val
      : DEFAULT_OPERATION_LIMITS[currency];
  } catch {
    return DEFAULT_OPERATION_LIMITS[currency];
  }
}

function CurrencyFlag({
  currency,
  className = "h-4 w-4",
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

export function AddMoneyPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>(DEPOSIT_METHODS[0].value);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [walletAlias, setWalletAlias] = useState<string>("");
  const [balances, setBalances] = useState<Record<CurrencyCode, number>>({
    ARS: 0,
    USD: 0,
    EUR: 0,
  });

  useEffect(() => {
    let active = true;
    walletService
      .getBalances()
      .then((res) => {
        if (!active) return;
        const nextBalances: Record<CurrencyCode, number> = {
          ARS: 0,
          USD: 0,
          EUR: 0,
        };
        for (const item of res.balances ?? []) {
          const parsed = Number(item.amount);
          if (
            Number.isFinite(parsed) &&
            CURRENCY_LIST.includes(item.currency)
          ) {
            nextBalances[item.currency] = parsed;
          }
        }
        setBalances(nextBalances);
      })
      .catch(() => {
        // Mantiene 0 si no hay conexión o el endpoint falla
      });

    apiClient
      .get<WalletAliasResponse>("/api/wallet/alias")
      .then((res) => {
        if (!active) return;
        if (typeof res?.alias === "string" && res.alias.trim()) {
          setWalletAlias(res.alias.trim());
        }
      })
      .catch(() => {
        // Si falla la consulta del alias, se mantiene vacío hasta que responda
      });

    return () => {
      active = false;
    };
  }, []);

  const numericAmount = Number(amount);
  const isValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const maxOperationLimit = getStoredLimit(currency);
  const selectedMethodMeta =
    DEPOSIT_METHODS.find((item) => item.value === method) ?? DEPOSIT_METHODS[0];
  const quickAmounts = QUICK_AMOUNTS_BY_CURRENCY[currency];
  const formattedTotal = formatCurrencyAmount(
    isValidAmount ? numericAmount : 0,
    currency,
  );

  const holderName = user?.name?.trim() || "Usuario Auria";
  const userEmail = user?.email?.trim() || "";
  const displayAlias = walletAlias || "Cargando alias…";
  const isBankTransfer = method === "Transferencia bancaria";

  const handleCopy = async (fieldKey: string, value: string) => {
    if (!value || value === "Cargando alias…") return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      window.setTimeout(() => {
        setCopiedField((current) => (current === fieldKey ? null : current));
      }, 2000);
    } catch {
      // Ignora silenciosamente si el navegador bloquea el portapapeles
    }
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    if (error) setError(null);
  };

  const handleQuickAmountSelect = (presetAmount: number) => {
    setAmount(String(presetAmount));
    if (error) setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidAmount) {
      setError("Ingresá un monto mayor a 0.");
      return;
    }

    if (numericAmount > maxOperationLimit) {
      setError(
        `El monto supera tu límite por operación en ${currency} (${formatCurrencyAmount(maxOperationLimit, currency)}).`,
      );
      return;
    }

    setError(null);
    navigate("/transactions/confirmation", {
      state: {
        operationType: "add",
        title: "Añadir dinero",
        amount: numericAmount,
        decimalAmount: numericAmount.toFixed(2),
        feeAmount: 0,
        feeRate: 0,
        currency,
        method,
        referenceCode: isBankTransfer
          ? walletAlias || userEmail || SIMULATED_DEPOSIT_CODE
          : SIMULATED_DEPOSIT_CODE,
      },
    });
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-110 space-y-5 pb-4 lg:max-w-4xl lg:space-y-6 lg:pb-4">
      <header className="relative flex items-center lg:hidden">
        <Link
          to="/operations"
          aria-label="Volver a Operaciones"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl font-bold text-auria-ink no-underline transition hover:bg-auria-card"
        >
          ←
        </Link>
        <h1 className="font-display flex-1 pr-10 text-center text-[22px] font-bold tracking-tight text-auria-ink">
          Añadir dinero
        </h1>
      </header>

      <header className="hidden items-center justify-between gap-3 lg:flex lg:pt-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[30px] lg:leading-tight">
          Añadir dinero
        </h1>
        <Link
          to="/operations"
          className="text-xs font-bold text-auria-forest no-underline hover:underline lg:text-sm"
        >
          ← Operaciones
        </Link>
      </header>

      <form onSubmit={handleSubmit} noValidate className="min-w-0">
        <div className="min-w-0 space-y-5 lg:hidden">
          <section aria-label="Cuenta destino" className="space-y-2">
            <span className="block text-base font-bold text-auria-ink">
              A tu cuenta
            </span>

            <div className="grid grid-cols-3 gap-2">
              {CURRENCY_LIST.map((code) => {
                const selected = currency === code;

                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleCurrencyChange(code)}
                    aria-pressed={selected}
                    className={`flex min-h-22 min-w-0 cursor-pointer flex-col justify-between rounded-2xl border px-2.5 py-3 text-left transition active:scale-[0.98] ${
                      selected
                        ? "border-auria-forest bg-auria-lime-soft text-auria-forest shadow-2xs"
                        : "border-auria-border bg-auria-card text-auria-ink hover:border-auria-forest/40 hover:bg-auria-lime-soft/35"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="text-sm font-extrabold tracking-wide">
                        {code}
                      </span>
                      <CurrencyFlag currency={code} className="h-5 w-5" />
                    </div>

                    <p className="mt-2.5 text-xs font-extrabold leading-tight tracking-tight whitespace-nowrap tabular-nums sm:text-[13px]">
                      {formatCurrencyAmount(balances[code] ?? 0, code)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <section
            aria-label="Medio de ingreso"
            className="min-w-0 space-y-2.5"
          >
            <span className="block text-base font-bold text-auria-ink">
              Medio de ingreso
            </span>

            <div className="grid grid-cols-2 gap-2">
              {DEPOSIT_METHODS.map((item) => {
                const selected = method === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setMethod(item.value)}
                    aria-pressed={selected}
                    className={`min-h-12 cursor-pointer rounded-2xl border px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
                      selected
                        ? "border-auria-forest bg-auria-lime-soft text-auria-forest"
                        : "border-auria-border bg-auria-card text-auria-ink hover:bg-auria-cream"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {isBankTransfer ? (
              <div className="min-w-0 space-y-2 rounded-2xl border border-auria-border bg-auria-card/85 px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Alias</span>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-auria-ink">
                      {displayAlias}
                    </span>
                    <button
                      type="button"
                      disabled={!walletAlias}
                      onClick={() => void handleCopy("alias", walletAlias)}
                      className="shrink-0 cursor-pointer rounded-full border border-auria-border bg-white px-2.5 py-0.5 text-[11px] font-bold text-auria-forest transition hover:bg-auria-cream disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {copiedField === "alias" ? "¡Copiado!" : "Copiar"}
                    </button>
                  </div>
                </div>

                {userEmail && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-auria-muted">Email</span>
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-xs font-semibold text-auria-ink">
                        {userEmail}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy("email", userEmail)}
                        className="shrink-0 cursor-pointer rounded-full border border-auria-border bg-white px-2.5 py-0.5 text-[11px] font-bold text-auria-forest transition hover:bg-auria-cream"
                      >
                        {copiedField === "email" ? "¡Copiado!" : "Copiar"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="min-w-0 space-y-2 rounded-2xl border border-auria-border bg-auria-card/85 px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Redes</span>
                  <span className="font-semibold text-auria-ink">
                    Pago Fácil / Rapipago
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Código</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-auria-ink">
                      {SIMULATED_DEPOSIT_CODE}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy("deposit", SIMULATED_DEPOSIT_CODE)
                      }
                      className="shrink-0 cursor-pointer rounded-full border border-auria-border bg-white px-2.5 py-0.5 text-[11px] font-bold text-auria-forest transition hover:bg-auria-cream"
                    >
                      {copiedField === "deposit" ? "¡Copiado!" : "Copiar"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section
            aria-label="Monto y comisión"
            className="min-w-0 space-y-2.5"
          >
            <label
              htmlFor="mobile-add-amount"
              className="block text-base font-bold text-auria-ink"
            >
              Monto a añadir
            </label>

            <div className="flex w-full min-w-0 items-center gap-2">
              <input
                id="mobile-add-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0,00"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  if (error) setError(null);
                }}
                className="min-h-14 w-0 min-w-0 flex-1 rounded-2xl border border-auria-border bg-auria-card px-4 py-3 text-2xl font-extrabold text-auria-ink tabular-nums placeholder:text-xl placeholder:font-bold placeholder:text-auria-muted focus:border-auria-forest focus:outline-none"
              />
              <span className="flex min-h-14 shrink-0 items-center rounded-2xl border border-auria-forest/30 bg-auria-lime-soft px-3.5 text-base font-extrabold text-auria-forest tabular-nums">
                {currency}
              </span>
            </div>

            <div
              aria-label="Montos sugeridos"
              className="grid grid-cols-4 gap-1.5"
            >
              {quickAmounts.map((preset) => {
                const isPresetSelected =
                  isValidAmount && numericAmount === preset;
                const compactLabel = new Intl.NumberFormat("es-AR", {
                  style: "currency",
                  currency,
                  maximumFractionDigits: 0,
                }).format(preset);

                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleQuickAmountSelect(preset)}
                    className={`min-w-0 cursor-pointer truncate rounded-full border px-1.5 py-1 text-center text-[10px] font-semibold tabular-nums transition active:scale-[0.98] ${
                      isPresetSelected
                        ? "border-auria-forest bg-auria-lime-soft text-auria-forest"
                        : "border-auria-border bg-auria-card text-auria-muted hover:border-auria-forest/40 hover:text-auria-ink"
                    }`}
                  >
                    +{compactLabel}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 rounded-2xl border border-auria-border bg-auria-card/75 px-4 py-3 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-auria-muted">Comisión</span>
                <span className="font-semibold text-auria-forest">
                  Sin cargo
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-auria-border/70 pt-2">
                <span className="font-bold text-auria-ink">
                  Total a acreditar
                </span>
                <span className="text-base font-extrabold text-auria-forest">
                  {formattedTotal}
                </span>
              </div>
            </div>
          </section>

          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="pt-6">
            <Button
              type="submit"
              className="min-h-14 w-full rounded-full text-[17px] font-semibold"
            >
              Continuar
            </Button>
          </div>
        </div>

        <Card className="hidden space-y-6 rounded-3xl border border-auria-border bg-auria-card p-8 shadow-2xs lg:block">
          <div className="space-y-2.5">
            <p className="text-base font-bold text-auria-ink">Moneda</p>
            <div className="grid grid-cols-3 gap-3">
              {CURRENCY_LIST.map((code) => {
                const selected = currency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleCurrencyChange(code)}
                    aria-pressed={selected}
                    className={`min-h-13 cursor-pointer rounded-2xl border py-2.5 text-base font-bold tabular-nums transition ${
                      selected
                        ? "border-auria-forest bg-auria-forest text-white"
                        : "border-auria-border bg-white text-auria-ink hover:bg-auria-cream"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 border-t border-auria-border/70 pt-5">
            <div className="space-y-2">
              <label
                htmlFor="add-money-method"
                className="block text-base font-bold text-auria-ink"
              >
                Medio de ingreso
              </label>
              <select
                id="add-money-method"
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                className="min-h-12 w-full rounded-2xl border border-auria-border bg-white px-4 text-base font-medium text-auria-ink focus-visible:outline-2 focus-visible:outline-auria-forest"
              >
                {DEPOSIT_METHODS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-auria-muted">
                {selectedMethodMeta.hint}
              </p>
            </div>

            {isBankTransfer ? (
              <section
                aria-label="Datos para transferencia bancaria"
                className="space-y-3 rounded-2xl border border-auria-border bg-auria-page/65 p-5 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-auria-ink">
                    Datos de tu cuenta Auria
                  </p>
                  <span className="rounded-full bg-auria-lime-soft px-3 py-1 text-xs font-semibold text-auria-forest">
                    Acreditación inmediata
                  </span>
                </div>

                <dl className="space-y-3 border-t border-auria-border/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Titular</dt>
                    <dd className="font-semibold text-auria-ink">
                      {holderName}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Entidad</dt>
                    <dd className="font-semibold text-auria-ink">
                      Auria Digital S.A.
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Alias</dt>
                    <dd className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold text-auria-ink">
                        {displayAlias}
                      </span>
                      <button
                        type="button"
                        disabled={!walletAlias}
                        onClick={() => void handleCopy("alias", walletAlias)}
                        className="cursor-pointer rounded-full border border-auria-border bg-white px-3 py-1 text-xs font-bold text-auria-forest transition hover:bg-auria-cream disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {copiedField === "alias" ? "¡Copiado!" : "Copiar"}
                      </button>
                    </dd>
                  </div>

                  {userEmail && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-auria-muted">Email</dt>
                      <dd className="flex items-center gap-2.5">
                        <span className="font-semibold text-auria-ink">
                          {userEmail}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy("email", userEmail)}
                          className="cursor-pointer rounded-full border border-auria-border bg-white px-3 py-1 text-xs font-bold text-auria-forest transition hover:bg-auria-cream"
                        >
                          {copiedField === "email" ? "¡Copiado!" : "Copiar"}
                        </button>
                      </dd>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Cuenta destino</dt>
                    <dd className="font-semibold text-auria-ink">
                      Caja en {currency}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : (
              <section
                aria-label="Datos para depósito en efectivo"
                className="space-y-3 rounded-2xl border border-auria-border bg-auria-page/65 p-5 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-auria-ink">
                    Comprobante de depósito
                  </p>
                  <span className="rounded-full bg-auria-cream px-3 py-1 text-xs font-semibold text-auria-muted">
                    Válido por 24 h
                  </span>
                </div>

                <dl className="space-y-3 border-t border-auria-border/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Redes habilitadas</dt>
                    <dd className="font-semibold text-auria-ink">
                      Pago Fácil / Rapipago
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Código de depósito</dt>
                    <dd className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-auria-ink">
                        {SIMULATED_DEPOSIT_CODE}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy("deposit", SIMULATED_DEPOSIT_CODE)
                        }
                        className="cursor-pointer rounded-full border border-auria-border bg-white px-3 py-1 text-xs font-bold text-auria-forest transition hover:bg-auria-cream"
                      >
                        {copiedField === "deposit" ? "¡Copiado!" : "Copiar"}
                      </button>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-auria-muted">Importe a entregar</dt>
                    <dd className="font-bold text-auria-ink tabular-nums">
                      {formattedTotal}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </div>

          <div className="space-y-2.5 border-t border-auria-border/70 pt-5">
            <div className="[&_label]:text-base [&_label]:font-bold [&_label]:text-auria-ink">
              <Input
                label="Monto a añadir"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0.00"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  if (error) setError(null);
                }}
                error={error ?? undefined}
              />
            </div>

            <div
              aria-label="Montos sugeridos"
              className="flex flex-wrap items-center gap-2"
            >
              {quickAmounts.map((preset) => {
                const isPresetSelected =
                  isValidAmount && numericAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleQuickAmountSelect(preset)}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition ${
                      isPresetSelected
                        ? "border-auria-forest bg-auria-lime-soft text-auria-forest"
                        : "border-auria-border bg-auria-page/60 text-auria-muted hover:border-auria-forest/40 hover:text-auria-ink"
                    }`}
                  >
                    +{formatCurrencyAmount(preset, currency)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-auria-cream/70 px-5 py-4">
            <span className="text-sm font-semibold text-auria-muted">
              Total a acreditar
            </span>
            <span className="text-2xl font-bold text-auria-forest tabular-nums">
              {formattedTotal}
            </span>
          </div>

          <Button
            type="submit"
            className="min-h-14 w-full rounded-full text-base font-semibold"
          >
            Continuar
          </Button>
        </Card>
      </form>
    </div>
  );
}
