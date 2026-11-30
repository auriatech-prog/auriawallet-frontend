import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, Input } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

const CURRENCY_LIST: CurrencyCode[] = [...SUPPORTED_CURRENCIES];
const LIMITS_STORAGE_KEY = "auria_wallet_operation_limits";

const DEFAULT_OPERATION_LIMITS: Record<CurrencyCode, number> = {
  ARS: 2500000,
  USD: 5000,
  EUR: 4500,
};

const QUICK_AMOUNTS_BY_CURRENCY: Record<CurrencyCode, number[]> = {
  ARS: [5000, 15000, 30000, 50000],
  USD: [25, 50, 100, 250],
  EUR: [25, 50, 100, 250],
};

const SEND_COMMISSION_RATE = 0.01;

interface RecipientPreview {
  fullName: string;
  alias: string;
  cbu: string;
  institution: string;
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

function getSendCommission(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Number((amount * SEND_COMMISSION_RATE).toFixed(2));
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

function previewRecipientAccount(rawInput: string): RecipientPreview | null {
  const cleaned = rawInput.trim();
  if (!cleaned) return null;

  const digitsOnly = cleaned.replace(/\D/g, "");
  const isCbuInput = digitsOnly.length >= 18;
  const isPhoneInput =
    !cleaned.includes("@") &&
    !isCbuInput &&
    digitsOnly.length >= 8 &&
    digitsOnly.length < 18;

  const knownAccounts: Record<string, RecipientPreview> = {
    juli: {
      fullName: "Juliana Gusella",
      alias: "juliana.auria.wallet",
      cbu: "0000003100084920194821",
      institution: "Auria Digital S.A.",
    },
    nico: {
      fullName: "Nicolás Herrera",
      alias: "nico.auria.wallet",
      cbu: "0000003100041928374650",
      institution: "Auria Digital S.A.",
    },
    nicolas: {
      fullName: "Nicolás Herrera",
      alias: "nicolas.auria.wallet",
      cbu: "0000003100041928374650",
      institution: "Auria Digital S.A.",
    },
  };

  const normalizedKey = cleaned
    .toLowerCase()
    .split(".")[0]
    .replace(/[^a-z0-9]/g, "");

  const matchedKnown = knownAccounts[normalizedKey];

  const words = cleaned
    .split(/[.\s_-]+/)
    .filter(
      (part) =>
        /[a-zA-Z]/.test(part) &&
        part.toLowerCase() !== "auria" &&
        part.toLowerCase() !== "wallet",
    );

  const derivedName =
    words.length > 0
      ? words
          .slice(0, 3)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ")
      : isPhoneInput
        ? `Contacto ${digitsOnly.slice(-4)}`
        : "Titular Cuenta Auria";

  const seedDigits = cleaned
    .split("")
    .reduce(
      (acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9000000000,
      1000000000,
    );

  const fallbackCbu = `0000003100${String(seedDigits).padStart(12, "0")}`;
  const slug =
    cleaned
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9.]/g, "") || "cuenta.auria";

  return {
    fullName: matchedKnown?.fullName || derivedName,
    alias:
      matchedKnown?.alias ||
      (isCbuInput
        ? "sin.alias.registrado"
        : isPhoneInput
          ? `tel:${digitsOnly}`
          : slug.includes(".")
            ? slug
            : `${slug}.auria.wallet`),
    cbu:
      matchedKnown?.cbu ||
      (isCbuInput ? digitsOnly.slice(0, 22).padEnd(22, "0") : fallbackCbu),
    institution: matchedKnown?.institution || "Auria Digital S.A.",
  };
}

export function SendMoneyPage() {
  const navigate = useNavigate();

  const [currency, setCurrency] = useState<CurrencyCode>("ARS");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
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

    return () => {
      active = false;
    };
  }, []);

  const numericAmount = Number(amount);
  const isValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const maxOperationLimit = getStoredLimit(currency);
  const quickAmounts = QUICK_AMOUNTS_BY_CURRENCY[currency];
  const commissionAmount = getSendCommission(isValidAmount ? numericAmount : 0);
  const totalDebitAmount =
    (isValidAmount ? numericAmount : 0) + commissionAmount;

  const formattedAmount = formatCurrencyAmount(
    isValidAmount ? numericAmount : 0,
    currency,
  );
  const formattedCommission = formatCurrencyAmount(commissionAmount, currency);
  const formattedTotalDebit = formatCurrencyAmount(totalDebitAmount, currency);

  const recipientPreview = useMemo(
    () => previewRecipientAccount(recipient),
    [recipient],
  );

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
    const trimmedRecipient = recipient.trim();

    if (!trimmedRecipient) {
      setError("Ingresá un alias, CBU/CVU, email o teléfono del destinatario.");
      return;
    }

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

    const availableBalance = balances[currency] ?? 0;
    if (totalDebitAmount > availableBalance) {
      setError(
        `Saldo insuficiente en ${currency}. Disponible: ${formatCurrencyAmount(availableBalance, currency)}.`,
      );
      return;
    }

    setError(null);
    navigate("/transactions/confirmation", {
      state: {
        operationType: "send",
        title: "Enviar dinero",
        recipient: trimmedRecipient,
        recipientName: recipientPreview?.fullName,
        recipientAlias: recipientPreview?.alias,
        recipientCbu: recipientPreview?.cbu,
        recipientBank: recipientPreview?.institution,
        amount: numericAmount,
        commission: commissionAmount,
        totalDebit: totalDebitAmount,
        currency,
        note: note.trim() || undefined,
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
          Enviar dinero
        </h1>
      </header>

      <header className="hidden items-center justify-between gap-3 lg:flex lg:pt-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[30px] lg:leading-tight">
          Enviar dinero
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
          <section aria-label="Cuenta de origen" className="space-y-2">
            <span className="block text-base font-bold text-auria-ink">
              Desde tu cuenta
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

          <section aria-label="Destinatario" className="min-w-0 space-y-2.5">
            <label
              htmlFor="mobile-send-recipient"
              className="block text-base font-bold text-auria-ink"
            >
              Destinatario
            </label>

            <input
              id="mobile-send-recipient"
              type="text"
              placeholder="Alias, CBU/CVU, email o teléfono"
              value={recipient}
              onChange={(event) => {
                setRecipient(event.target.value);
                if (error) setError(null);
              }}
              className="min-h-13 w-full min-w-0 rounded-2xl border border-auria-border bg-auria-card px-4 py-3 text-base font-medium text-auria-ink placeholder:text-auria-muted focus:border-auria-forest focus:outline-none"
            />

            {recipientPreview && (
              <div className="min-w-0 space-y-1 rounded-2xl border border-auria-border bg-auria-card/85 px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Para</span>
                  <span className="truncate font-bold text-auria-ink">
                    {recipientPreview.fullName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Destino</span>
                  <span className="truncate font-mono text-xs font-semibold text-auria-ink">
                    {recipientPreview.alias}
                  </span>
                </div>
              </div>
            )}
          </section>

          <section
            aria-label="Monto y comisión"
            className="min-w-0 space-y-2.5"
          >
            <label
              htmlFor="mobile-send-amount"
              className="block text-base font-bold text-auria-ink"
            >
              Monto a enviar
            </label>

            <div className="flex w-full min-w-0 items-center gap-2">
              <input
                id="mobile-send-amount"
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
                    {compactLabel}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 rounded-2xl border border-auria-border bg-auria-card/75 px-4 py-3 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-auria-muted">Comisión (1%)</span>
                <span className="font-semibold text-auria-ink">
                  {formattedCommission}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-auria-border/70 pt-2">
                <span className="font-bold text-auria-ink">
                  Total a debitar
                </span>
                <span className="text-base font-extrabold text-auria-forest">
                  {formattedTotalDebit}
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
              Revisar envío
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

          <div className="space-y-3 border-t border-auria-border/70 pt-5">
            <div className="[&_label]:text-base [&_label]:font-bold [&_label]:text-auria-ink">
              <Input
                label="Destinatario"
                type="text"
                placeholder="Alias, CBU/CVU o email"
                value={recipient}
                onChange={(event) => {
                  setRecipient(event.target.value);
                  if (error) setError(null);
                }}
              />
            </div>

            {recipientPreview && (
              <div className="space-y-2 rounded-2xl border border-auria-border bg-auria-page/65 px-5 py-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Titular</span>
                  <span className="font-semibold text-auria-ink">
                    {recipientPreview.fullName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">Alias</span>
                  <span className="font-mono font-semibold text-auria-ink">
                    {recipientPreview.alias}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-auria-muted">CBU / CVU</span>
                  <span className="font-mono font-semibold text-auria-ink tabular-nums">
                    {recipientPreview.cbu}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-auria-border/70 pt-5">
            <div className="[&_label]:text-base [&_label]:font-bold [&_label]:text-auria-ink">
              <Input
                label="Monto a enviar"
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
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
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
                      {formatCurrencyAmount(preset, currency)}
                    </button>
                  );
                })}
              </div>

              <span className="text-sm text-auria-muted tabular-nums">
                Disponible:{" "}
                <strong className="font-semibold text-auria-ink">
                  {formatCurrencyAmount(balances[currency] ?? 0, currency)}
                </strong>
              </span>
            </div>
          </div>

          <div className="border-t border-auria-border/70 pt-5 [&_label]:text-base [&_label]:font-bold [&_label]:text-auria-ink">
            <Input
              label="Motivo o referencia (opcional)"
              type="text"
              placeholder="Ej.: Pago compartido"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="space-y-2 rounded-2xl bg-auria-cream/70 px-5 py-4 text-sm tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-auria-muted">
                Monto a enviar
              </span>
              <span className="font-bold text-auria-ink">
                {formattedAmount}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-auria-muted">
                Comisión (1%)
              </span>
              <span className="font-semibold text-auria-ink">
                {formattedCommission}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-auria-border/70 pt-2.5">
              <span className="text-sm font-bold text-auria-ink">
                Total a debitar
              </span>
              <span className="text-2xl font-bold text-auria-forest">
                {formattedTotalDebit}
              </span>
            </div>
          </div>

          <Button
            type="submit"
            className="min-h-14 w-full rounded-full text-base font-semibold"
          >
            Revisar envío
          </Button>
        </Card>
      </form>
    </div>
  );
}
