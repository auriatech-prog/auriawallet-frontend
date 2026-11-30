import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, Input } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

const CURRENCY_LIST: CurrencyCode[] = [...SUPPORTED_CURRENCIES];

const USD_REFERENCE_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  ARS: 1150,
};

const QUICK_AMOUNTS_BY_CURRENCY: Record<CurrencyCode, number[]> = {
  ARS: [10000, 25000, 50000, 100000],
  USD: [50, 100, 250, 500],
  EUR: [50, 100, 250, 500],
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "US$",
  EUR: "€",
  ARS: "$",
};

const CONVERSION_FEE_RATE = 0.01; // 1% de comisión sobre el monto convertido

function getFallbackRate(from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return 1;
  const fromInUsd = 1 / USD_REFERENCE_RATES[from];
  return fromInUsd * USD_REFERENCE_RATES[to];
}

function parseAmountInput(rawValue: string): number {
  const cleaned = rawValue.replace(/[^0-9.,]/g, "").trim();
  if (!cleaned) return 0;

  if (cleaned.includes(",") && cleaned.includes(".")) {
    const normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
    return Number(normalized);
  }

  return Number(cleaned.replace(",", "."));
}

function formatPlainNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0,00";
  return value.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function toEditableNumberString(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return String(Number(value.toFixed(2))).replace(".", ",");
}

function toDotDecimalInputString(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return String(Number(value.toFixed(2)));
}

function CurrencyFlag({
  code,
  instanceId,
}: {
  code: CurrencyCode;
  instanceId: string;
}) {
  if (code === "USD") {
    const clipId = `usd-clip-${instanceId}`;
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6 shrink-0 rounded-full border border-auria-border/50"
        aria-hidden="true"
      >
        <clipPath id={clipId}>
          <circle cx="12" cy="12" r="12" />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          <rect width="24" height="24" fill="#ffffff" />
          <rect y="0" width="24" height="3.4" fill="#d9383a" />
          <rect y="6.8" width="24" height="3.4" fill="#d9383a" />
          <rect y="13.6" width="24" height="3.4" fill="#d9383a" />
          <rect y="20.4" width="24" height="3.6" fill="#d9383a" />
          <rect width="12.5" height="13.6" fill="#1d3b72" />
        </g>
      </svg>
    );
  }

  if (code === "EUR") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6 shrink-0 rounded-full"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="12" fill="#1744a6" />
        <circle
          cx="12"
          cy="12"
          r="6.5"
          fill="none"
          stroke="#f5c518"
          strokeWidth="1.6"
          strokeDasharray="1.5 2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const clipId = `ars-clip-${instanceId}`;
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 shrink-0 rounded-full border border-auria-border/50"
      aria-hidden="true"
    >
      <clipPath id={clipId}>
        <circle cx="12" cy="12" r="12" />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect y="0" width="24" height="8" fill="#6cb4ee" />
        <rect y="8" width="24" height="8" fill="#ffffff" />
        <rect y="16" width="24" height="8" fill="#6cb4ee" />
        <circle cx="12" cy="12" r="2.2" fill="#f5b82e" />
      </g>
    </svg>
  );
}

export function ConversionPage() {
  const navigate = useNavigate();
  const fromFlagId = useId();
  const toFlagId = useId();
  const mobileAmountInputRef = useRef<HTMLInputElement | null>(null);

  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>("USD");
  const [toCurrency, setToCurrency] = useState<CurrencyCode>("EUR");
  const [amount, setAmount] = useState("0,00");
  const [desktopAmountInput, setDesktopAmountInput] = useState("");
  const [isEditingMobileAmount, setIsEditingMobileAmount] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [walletBalances, setWalletBalances] = useState<
    Record<CurrencyCode, number>
  >({
    ARS: 0,
    USD: 0,
    EUR: 0,
  });
  const [liveRate, setLiveRate] = useState<number | null>(null);
  const [loadingPairKey, setLoadingPairKey] = useState<string | null>(null);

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
        setWalletBalances(nextBalances);
      })
      .catch(() => {
        // Mantiene saldos en 0 si el endpoint no responde
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (fromCurrency === toCurrency) {
      return;
    }

    let active = true;
    const pairKey = `${fromCurrency}->${toCurrency}`;

    queueMicrotask(() => {
      if (active) {
        setLoadingPairKey(pairKey);
      }
    });

    walletService
      .getExchangeRate({ from: fromCurrency, to: toCurrency })
      .then((res) => {
        if (!active) return;
        const parsedRate = Number(res.rate);
        setLiveRate(
          Number.isFinite(parsedRate) && parsedRate > 0
            ? parsedRate
            : getFallbackRate(fromCurrency, toCurrency),
        );
      })
      .catch(() => {
        if (!active) return;
        setLiveRate(getFallbackRate(fromCurrency, toCurrency));
      })
      .finally(() => {
        if (active) {
          setLoadingPairKey((current) =>
            current === pairKey ? null : current,
          );
        }
      });

    return () => {
      active = false;
    };
  }, [fromCurrency, toCurrency]);

  useEffect(() => {
    if (isEditingMobileAmount) {
      mobileAmountInputRef.current?.focus();
      mobileAmountInputRef.current?.select();
    }
  }, [isEditingMobileAmount]);

  const numericAmount = parseAmountInput(amount);
  const isValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const quickAmounts = QUICK_AMOUNTS_BY_CURRENCY[fromCurrency];

  const isLoadingRate =
    fromCurrency !== toCurrency &&
    loadingPairKey === `${fromCurrency}->${toCurrency}`;

  const rate = useMemo(
    () =>
      fromCurrency === toCurrency
        ? 1
        : (liveRate ?? getFallbackRate(fromCurrency, toCurrency)),
    [fromCurrency, toCurrency, liveRate],
  );

  const grossConvertedAmount = useMemo(
    () => (isValidAmount ? numericAmount * rate : 0),
    [isValidAmount, numericAmount, rate],
  );

  const feeAmount = useMemo(
    () =>
      isValidAmount
        ? Number((grossConvertedAmount * CONVERSION_FEE_RATE).toFixed(2))
        : 0,
    [isValidAmount, grossConvertedAmount],
  );

  const finalConvertedAmount = useMemo(
    () => (isValidAmount ? Math.max(grossConvertedAmount - feeAmount, 0) : 0),
    [isValidAmount, grossConvertedAmount, feeAmount],
  );

  const availableBalance = walletBalances[fromCurrency] ?? 0;
  const formattedAvailableBalance = formatCurrencyAmount(
    availableBalance,
    fromCurrency,
  );
  const formattedSourceAmount = formatCurrencyAmount(
    isValidAmount ? numericAmount : 0,
    fromCurrency,
  );
  const formattedGrossTargetAmount = formatCurrencyAmount(
    grossConvertedAmount,
    toCurrency,
  );
  const formattedFeeAmount = formatCurrencyAmount(feeAmount, toCurrency);
  const formattedFinalTargetAmount = formatCurrencyAmount(
    finalConvertedAmount,
    toCurrency,
  );

  const formattedMobileSourceNumber = formatPlainNumber(numericAmount);
  const formattedMobileTargetNumber = formatPlainNumber(grossConvertedAmount);
  const formattedMobileFeeNumber = formatPlainNumber(feeAmount);
  const formattedMobileFinalNumber = formatPlainNumber(finalConvertedAmount);

  const formattedDesktopRate = `1 ${fromCurrency} = ${
    rate >= 1 ? rate.toFixed(2) : rate.toFixed(6)
  } ${toCurrency}`;

  const formattedMobileRate = `${CURRENCY_SYMBOLS[fromCurrency]}1 = ${
    CURRENCY_SYMBOLS[toCurrency]
  }${
    rate >= 1
      ? rate.toFixed(2).replace(".", ",")
      : rate.toFixed(4).replace(".", ",")
  }`;

  const handleFromCurrencyChange = (nextFrom: CurrencyCode) => {
    setFromCurrency(nextFrom);
    if (nextFrom === toCurrency) {
      const fallback = CURRENCY_LIST.find((code) => code !== nextFrom) ?? "USD";
      setToCurrency(fallback);
    }
    if (error) setError(null);
  };

  const handleToCurrencyChange = (nextTo: CurrencyCode) => {
    setToCurrency(nextTo);
    if (nextTo === fromCurrency) {
      const fallback = CURRENCY_LIST.find((code) => code !== nextTo) ?? "ARS";
      setFromCurrency(fallback);
    }
    if (error) setError(null);
  };

  const handleInvertCurrencies = () => {
    const nextFrom = toCurrency;
    const nextTo = fromCurrency;
    setFromCurrency(nextFrom);
    setToCurrency(nextTo);

    if (isValidAmount) {
      const nextValue = Number(finalConvertedAmount.toFixed(2));
      setAmount(nextValue > 0 ? formatPlainNumber(nextValue) : "0,00");
      setDesktopAmountInput(
        nextValue > 0 ? toDotDecimalInputString(nextValue) : "",
      );
    }

    if (error) setError(null);
  };

  const handleQuickAmountSelect = (presetAmount: number) => {
    setAmount(formatPlainNumber(presetAmount));
    setDesktopAmountInput(String(presetAmount));
    if (error) setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidAmount) {
      setError("Ingresá un monto mayor a 0 para convertir.");
      return;
    }

    if (numericAmount > availableBalance) {
      setError(
        `Saldo insuficiente en ${fromCurrency}. Disponible: ${formattedAvailableBalance}.`,
      );
      return;
    }

    setError(null);
    navigate("/transactions/confirmation", {
      state: {
        operationType: "convert",
        title: "Convertir dinero",
        currency: fromCurrency,
        targetCurrency: toCurrency,
        amount: numericAmount,
        decimalAmount: numericAmount.toFixed(2),
        convertedAmount: finalConvertedAmount,
        grossConvertedAmount,
        feeAmount,
        feeRate: CONVERSION_FEE_RATE,
        rate,
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-110 space-y-5 pt-1 pb-8 lg:max-w-4xl lg:space-y-6 lg:pt-0 lg:pb-4">
      {/* Header mobile (< lg) arriba con respiro */}
      <header className="relative flex items-center justify-center pt-1 lg:hidden">
        <Link
          to="/operations"
          aria-label="Volver a Operaciones"
          className="absolute left-0 flex h-10 w-10 items-center justify-center rounded-full text-xl font-bold text-auria-ink no-underline transition hover:bg-auria-card"
        >
          ←
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink">
          Convertir monedas
        </h1>
      </header>

      {/* Header desktop (lg:) */}
      <header className="hidden items-center justify-between gap-3 pt-1 lg:flex">
        <h1 className="font-display text-[28px] leading-tight font-bold tracking-tight text-auria-ink lg:text-[30px]">
          Convertir dinero
        </h1>
        <Link
          to="/operations"
          className="text-base font-bold text-auria-forest no-underline hover:underline"
        >
          ← Operaciones
        </Link>
      </header>

      <form onSubmit={handleSubmit} noValidate>
        {/* Diseño mobile (< lg) directo sobre el fondo y sin scroll forzado */}
        <div className="space-y-4 pt-3 lg:hidden">
          {/* Bloque Convertís */}
          <div className="space-y-2.5 pb-1">
            <p className="text-base font-bold text-auria-forest">Convertís</p>

            <div className="flex items-center justify-between gap-3">
              <div className="relative inline-flex shrink-0 items-center gap-2 rounded-2xl border border-auria-border bg-auria-card/85 px-3 py-2">
                <CurrencyFlag code={fromCurrency} instanceId={fromFlagId} />
                <select
                  aria-label="Moneda de origen"
                  value={fromCurrency}
                  onChange={(event) =>
                    handleFromCurrencyChange(event.target.value as CurrencyCode)
                  }
                  className="cursor-pointer appearance-none bg-transparent pr-4 text-base font-bold text-auria-ink focus:outline-none"
                >
                  {CURRENCY_LIST.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 text-sm font-bold text-auria-ink"
                >
                  ›
                </span>
              </div>

              {isEditingMobileAmount ? (
                <input
                  ref={mobileAmountInputRef}
                  aria-label="Monto a convertir"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amount}
                  onChange={(event) => {
                    const raw = event.target.value.replace(/[^0-9.,]/g, "");
                    setAmount(raw);
                    setDesktopAmountInput(raw);
                    if (error) setError(null);
                  }}
                  onBlur={() => {
                    const parsed = parseAmountInput(amount);
                    setAmount(formatPlainNumber(parsed));
                    setDesktopAmountInput(toDotDecimalInputString(parsed));
                    setIsEditingMobileAmount(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const parsed = parseAmountInput(amount);
                      setAmount(formatPlainNumber(parsed));
                      setDesktopAmountInput(toDotDecimalInputString(parsed));
                      setIsEditingMobileAmount(false);
                    }
                  }}
                  className="ml-auto w-full max-w-44 bg-transparent py-1 text-right text-[28px] font-bold tracking-tight text-auria-ink tabular-nums focus:bg-transparent focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(toEditableNumberString(numericAmount));
                    setIsEditingMobileAmount(true);
                  }}
                  aria-label={`Editar monto a convertir: ${formattedMobileSourceNumber}`}
                  className="ml-auto inline-flex min-w-0 cursor-text items-center justify-end py-1 text-right text-[28px] font-bold tracking-tight text-auria-ink tabular-nums"
                >
                  <span className="truncate">
                    {formattedMobileSourceNumber}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end pt-0.5 text-sm text-auria-muted tabular-nums">
              <span>
                Disponible:{" "}
                <strong className="font-semibold text-auria-ink">
                  {formattedAvailableBalance}
                </strong>
              </span>
            </div>
          </div>

          {/* Línea divisoria centrada atravesando por detrás el botón circular */}
          <div className="relative flex items-center justify-center py-1">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-auria-border/80"
            />
            <button
              type="button"
              onClick={handleInvertCurrencies}
              aria-label="Invertir monedas"
              className="relative z-10 mx-auto flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-auria-lime text-lg font-bold text-auria-forest shadow-2xs transition hover:brightness-95"
            >
              ⇅
            </button>
          </div>

          {/* Bloque Recibís */}
          <div className="space-y-2.5 border-b border-auria-border/80 pb-4">
            <p className="text-base font-bold text-auria-forest">Recibís</p>

            <div className="flex items-center justify-between gap-3">
              <div className="relative inline-flex shrink-0 items-center gap-2 rounded-2xl border border-auria-border bg-auria-card/85 px-3 py-2">
                <CurrencyFlag code={toCurrency} instanceId={toFlagId} />
                <select
                  aria-label="Moneda de destino"
                  value={toCurrency}
                  onChange={(event) =>
                    handleToCurrencyChange(event.target.value as CurrencyCode)
                  }
                  className="cursor-pointer appearance-none bg-transparent pr-4 text-base font-bold text-auria-ink focus:outline-none"
                >
                  {CURRENCY_LIST.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 text-sm font-bold text-auria-ink"
                >
                  ›
                </span>
              </div>

              <p className="ml-auto truncate py-1 text-right text-[28px] font-bold tracking-tight text-auria-ink tabular-nums">
                {formattedMobileTargetNumber}
              </p>
            </div>

            {isValidAmount && (
              <div className="space-y-1.5 pt-2 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2 text-auria-muted">
                  <span>
                    Comisión ({(CONVERSION_FEE_RATE * 100).toFixed(0)}%)
                  </span>
                  <span className="font-semibold text-auria-ink">
                    {formattedMobileFeeNumber} {toCurrency}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-auria-border/60 pt-1.5 text-base font-bold text-auria-forest">
                  <span>Monto final a recibir</span>
                  <span>
                    {formattedMobileFinalNumber} {toCurrency}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Cartel de cotización centrado y sin etiqueta extra */}
          <div className="mt-4 flex items-center justify-center gap-2.5 rounded-2xl bg-auria-lime-soft px-4 py-3.5 text-auria-forest">
            <span aria-hidden="true" className="text-xl leading-none font-bold">
              ⇄
            </span>
            <p className="text-lg font-bold tabular-nums">
              {isLoadingRate ? "Actualizando cotización…" : formattedMobileRate}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="pt-4">
            <Button
              type="submit"
              className="min-h-14 w-full rounded-xl text-[17px] font-semibold"
            >
              Revisar conversión
            </Button>
          </div>
        </div>

        {/* Diseño desktop (lg:) amplio y en sintonía */}
        <Card className="hidden space-y-6 rounded-3xl border border-auria-border bg-auria-card p-8 shadow-2xs lg:block">
          <div className="space-y-2.5">
            <p className="text-base font-bold text-auria-ink">
              Moneda de origen
            </p>
            <div className="grid grid-cols-3 gap-3">
              {CURRENCY_LIST.map((code) => {
                const selected = fromCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleFromCurrencyChange(code)}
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

          <div className="space-y-2.5 border-t border-auria-border/70 pt-5 [&_label]:text-base [&_label]:font-bold [&_label]:text-auria-ink">
            <Input
              label={`Monto en ${fromCurrency}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="0.00"
              value={desktopAmountInput}
              onChange={(event) => {
                const nextRaw = event.target.value;
                setDesktopAmountInput(nextRaw);
                setAmount(nextRaw);
                if (error) setError(null);
              }}
              error={error ?? undefined}
            />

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
                      {formatCurrencyAmount(preset, fromCurrency)}
                    </button>
                  );
                })}
              </div>

              <span className="text-sm text-auria-muted tabular-nums">
                Disponible:{" "}
                <strong className="font-semibold text-auria-ink">
                  {formattedAvailableBalance}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-auria-border/70" />
            <button
              type="button"
              onClick={handleInvertCurrencies}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-auria-border bg-white px-4 py-2 text-sm font-bold text-auria-ink shadow-2xs transition hover:border-auria-forest/40 hover:bg-auria-cream"
            >
              <span aria-hidden="true">⇅</span>
              <span>Invertir</span>
            </button>
            <div className="h-px flex-1 bg-auria-border/70" />
          </div>

          <div className="space-y-2.5">
            <p className="text-base font-bold text-auria-ink">
              Moneda de destino
            </p>
            <div className="grid grid-cols-3 gap-3">
              {CURRENCY_LIST.map((code) => {
                const selected = toCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleToCurrencyChange(code)}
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

          <div className="space-y-2.5 rounded-2xl bg-auria-cream/70 px-5 py-4 text-sm tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="text-auria-muted">Cotización de referencia</span>
              <span className="font-semibold text-auria-ink">
                {isLoadingRate ? "Actualizando…" : formattedDesktopRate}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-auria-muted">Monto a convertir</span>
              <span className="font-semibold text-auria-ink">
                {formattedSourceAmount}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-auria-muted">Monto estimado</span>
              <span className="font-semibold text-auria-ink">
                {formattedGrossTargetAmount}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-auria-muted">
                Comisión ({(CONVERSION_FEE_RATE * 100).toFixed(0)}%)
              </span>
              <span className="font-semibold text-auria-ink">
                {formattedFeeAmount}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-auria-border/70 pt-2.5">
              <span className="text-sm font-bold text-auria-ink">
                Monto final a recibir
              </span>
              <span className="text-2xl font-bold text-auria-forest">
                {formattedFinalTargetAmount}
              </span>
            </div>
          </div>

          <Button
            type="submit"
            className="min-h-14 w-full rounded-full text-base font-semibold"
          >
            Confirmar conversión
          </Button>
        </Card>
      </form>
    </div>
  );
}
