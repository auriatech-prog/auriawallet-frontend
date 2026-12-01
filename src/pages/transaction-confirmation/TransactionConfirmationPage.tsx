import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button, Card } from "@/components/ui";
import { formatCurrencyAmount } from "@/config/currencies";
import { ApiError, createIdempotencyKey } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

interface ConfirmationState {
  operationType?: "convert" | "send" | "add" | "buy" | "sell" | string;
  title?: string;
  currency?: CurrencyCode;
  targetCurrency?: CurrencyCode;
  amount?: number;
  decimalAmount?: string;
  commission?: number;
  totalDebit?: number;
  convertedAmount?: number;
  grossConvertedAmount?: number;
  feeAmount?: number;
  feeRate?: number;
  rate?: number;
  recipient?: string;
  recipientEmail?: string;
  recipientName?: string;
  recipientAlias?: string;
  note?: string;
}

const DEFAULT_FEE_RATE = 0.01;

function toDecimalString(amount: number, explicitDecimal?: string): string {
  if (explicitDecimal && explicitDecimal.trim()) {
    return explicitDecimal.trim().replace(",", ".");
  }
  return amount.toFixed(2);
}

function getConfirmationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos conectar con el servidor. Revisá tu conexión e intentá nuevamente.";
  }

  if (error.status === 0) {
    return "No pudimos conectar con el servidor. Revisá tu conexión e intentá nuevamente.";
  }

  if (error.status === 401) {
    return "Tu sesión venció o no es válida. Volvé a iniciar sesión.";
  }

  if (error.status === 409) {
    return (
      error.message ||
      "Ya existe una solicitud con este identificador o datos en conflicto."
    );
  }

  if (error.status === 422) {
    return (
      error.message ||
      "Saldo insuficiente o importe inválido para completar la operación."
    );
  }

  if (error.status === 503) {
    return (
      error.message ||
      "La cotización o el servicio de operaciones no está disponible en este momento."
    );
  }

  return (
    error.message || "No pudimos procesar la operación. Intentá nuevamente."
  );
}

export function TransactionConfirmationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as ConfirmationState | null) ?? null;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [idempotencyKey] = useState<string>(() => createIdempotencyKey());

  const operationType = state?.operationType ?? "convert";
  const isSend = operationType === "send";
  const isAdd = operationType === "add";
  const isBuy = operationType === "buy";
  const isSell = operationType === "sell";
  const isConversion = operationType === "convert";

  const title =
    state?.title ??
    (isSend
      ? "Enviar dinero"
      : isAdd
        ? "Añadir dinero"
        : isBuy
          ? "Comprar moneda"
          : isSell
            ? "Vender moneda"
            : "Convertir dinero");

  const currency: CurrencyCode = state?.currency ?? (isSend ? "ARS" : "USD");
  const targetCurrency: CurrencyCode = state?.targetCurrency ?? "EUR";
  const amount =
    typeof state?.amount === "number" && state.amount > 0 ? state.amount : 100;
  const decimalAmount = toDecimalString(amount, state?.decimalAmount);
  const rate =
    typeof state?.rate === "number" && state.rate > 0
      ? state.rate
      : currency === "USD" && targetCurrency === "EUR"
        ? 0.92
        : 1;

  const passedGrossConvertedAmount = state?.grossConvertedAmount;
  const passedFeeAmount = state?.feeAmount ?? state?.commission;
  const passedConvertedAmount = state?.convertedAmount;
  const passedTotalDebit = state?.totalDebit;

  const grossConvertedAmount = useMemo(() => {
    if (!isConversion) return amount;
    if (typeof passedGrossConvertedAmount === "number") {
      return passedGrossConvertedAmount;
    }
    return amount * rate;
  }, [isConversion, amount, rate, passedGrossConvertedAmount]);

  const feeRate =
    typeof state?.feeRate === "number"
      ? state.feeRate
      : isAdd || isSend
        ? 0
        : DEFAULT_FEE_RATE;

  const feeAmount = useMemo(() => {
    if (typeof passedFeeAmount === "number") {
      return passedFeeAmount;
    }
    if (isAdd || isSend) return 0;
    const base = isConversion ? grossConvertedAmount : amount;
    return Number((base * feeRate).toFixed(2));
  }, [
    passedFeeAmount,
    isAdd,
    isSend,
    isConversion,
    grossConvertedAmount,
    amount,
    feeRate,
  ]);

  const totalDebitAmount =
    typeof passedTotalDebit === "number"
      ? passedTotalDebit
      : isSend
        ? amount
        : amount;

  const finalReceivedAmount = isConversion
    ? typeof passedConvertedAmount === "number"
      ? passedConvertedAmount
      : Math.max(grossConvertedAmount - feeAmount, 0)
    : Math.max(amount - feeAmount, 0);

  const formattedBaseAmount = formatCurrencyAmount(amount, currency);
  const formattedTotalDebitAmount = formatCurrencyAmount(
    totalDebitAmount,
    currency,
  );
  const formattedFeeAmount = formatCurrencyAmount(
    feeAmount,
    isConversion ? targetCurrency : currency,
  );
  const formattedFinalAmount = formatCurrencyAmount(
    finalReceivedAmount,
    isConversion ? targetCurrency : currency,
  );
  const formattedRate = `1 ${currency} = ${
    rate >= 1 ? rate.toFixed(2) : rate.toFixed(6)
  } ${targetCurrency}`;

  const backTarget = isSend
    ? "/operations/send"
    : isAdd
      ? "/operations/add"
      : isConversion
        ? "/operations/convert"
        : "/operations";

  const confirmButtonLabel = isSend
    ? "Confirmar envío"
    : isConversion
      ? "Confirmar conversión"
      : "Confirmar operación";

  const baseAmountLabel = isSend
    ? "Monto a enviar"
    : isAdd
      ? "Monto a añadir"
      : "Monto a debitar";

  const finalSummaryLabel = isSend
    ? "Total a debitar"
    : isAdd
      ? "Total a acreditar"
      : "Monto a recibir";

  const finalSummaryValue = isSend
    ? formattedTotalDebitAmount
    : formattedFinalAmount;

  const rawRecipient = (state?.recipient || "").trim();
  const explicitAlias = (state?.recipientAlias || "").trim();
  const inferredAlias =
    explicitAlias ||
    (rawRecipient.toLowerCase().startsWith("auria.") ? rawRecipient : "");
  const recipientEmail = !inferredAlias
    ? (state?.recipientEmail || rawRecipient).trim().toLowerCase()
    : "";
  const recipientDisplay =
    state?.recipientName || inferredAlias || recipientEmail || rawRecipient;

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      let transactionId: string | undefined;
      let resolvedRate = rate;
      let resolvedCredited = finalReceivedAmount;
      let resolvedDebited = totalDebitAmount;

      if (isConversion) {
        const result = await walletService.convertCurrency(
          {
            fromCurrency: currency,
            toCurrency: targetCurrency,
            amount: decimalAmount,
          },
          idempotencyKey,
        );
        transactionId = result.transactionId;
        if (
          result.exchangeRate &&
          Number.isFinite(Number(result.exchangeRate))
        ) {
          resolvedRate = Number(result.exchangeRate);
        }
        if (
          result.amountCredited &&
          Number.isFinite(Number(result.amountCredited))
        ) {
          resolvedCredited = Number(result.amountCredited);
        }
        if (
          result.amountDebited &&
          Number.isFinite(Number(result.amountDebited))
        ) {
          resolvedDebited = Number(result.amountDebited);
        }
      } else if (isAdd) {
        const result = await walletService.deposit(
          {
            currency,
            amount: decimalAmount,
          },
          idempotencyKey,
        );
        transactionId = result.transactionId;
        if (
          result.amountCredited &&
          Number.isFinite(Number(result.amountCredited))
        ) {
          resolvedCredited = Number(result.amountCredited);
        } else {
          resolvedCredited = amount;
        }
      } else if (isSend) {
        if (!inferredAlias && !recipientEmail) {
          setIsSubmitting(false);
          setSubmitError(
            "Falta el email o alias del destinatario para completar la transferencia.",
          );
          return;
        }

        const result = await walletService.transfer(
          inferredAlias
            ? {
                currency,
                amount: decimalAmount,
                recipientAlias: inferredAlias,
              }
            : {
                currency,
                amount: decimalAmount,
                recipientEmail,
              },
          idempotencyKey,
        );
        transactionId = result.transactionId;
        if (
          result.amountDebited &&
          Number.isFinite(Number(result.amountDebited))
        ) {
          resolvedDebited = Number(result.amountDebited);
        } else {
          resolvedDebited = amount;
        }
      } else if (isBuy) {
        if (currency !== "USD" && currency !== "EUR") {
          setIsSubmitting(false);
          setSubmitError(
            "Para comprar moneda desde el backend seleccioná USD o EUR.",
          );
          return;
        }

        const result = await walletService.buyCurrency(
          {
            currency,
            amount: decimalAmount,
          },
          idempotencyKey,
        );
        transactionId = result.transactionId;
        if (
          result.exchangeRate &&
          Number.isFinite(Number(result.exchangeRate))
        ) {
          resolvedRate = Number(result.exchangeRate);
        }
        if (
          result.amountCredited &&
          Number.isFinite(Number(result.amountCredited))
        ) {
          resolvedCredited = Number(result.amountCredited);
        }
        if (
          result.amountDebited &&
          Number.isFinite(Number(result.amountDebited))
        ) {
          resolvedDebited = Number(result.amountDebited);
        }
      } else if (isSell) {
        if (currency !== "USD" && currency !== "EUR") {
          setIsSubmitting(false);
          setSubmitError(
            "Para vender moneda desde el backend seleccioná USD o EUR.",
          );
          return;
        }

        const result = await walletService.sellCurrency(
          {
            currency,
            amount: decimalAmount,
          },
          idempotencyKey,
        );
        transactionId = result.transactionId;
        if (
          result.exchangeRate &&
          Number.isFinite(Number(result.exchangeRate))
        ) {
          resolvedRate = Number(result.exchangeRate);
        }
        if (
          result.amountCredited &&
          Number.isFinite(Number(result.amountCredited))
        ) {
          resolvedCredited = Number(result.amountCredited);
        }
        if (
          result.amountDebited &&
          Number.isFinite(Number(result.amountDebited))
        ) {
          resolvedDebited = Number(result.amountDebited);
        }
      }

      navigate("/transactions/success", {
        state: {
          transactionId,
          operationType,
          title,
          currency,
          targetCurrency,
          amount,
          commission: isSend || isAdd ? feeAmount : undefined,
          totalDebit: isSend ? resolvedDebited : resolvedDebited,
          convertedAmount: isConversion ? resolvedCredited : amount,
          feeAmount,
          feeRate,
          rate: resolvedRate,
          recipient: inferredAlias || recipientEmail || state?.recipient,
          recipientEmail: recipientEmail || undefined,
          recipientName: state?.recipientName,
          recipientAlias: inferredAlias || undefined,
          note: state?.note,
        },
      });
    } catch (error) {
      setIsSubmitting(false);
      setSubmitError(getConfirmationErrorMessage(error));
    }
  };

  return (
    <div className="mx-auto w-full max-w-110 space-y-5 pt-1 pb-8 lg:max-w-4xl lg:space-y-6 lg:pt-0 lg:pb-4">
      <header className="relative flex items-center justify-center pt-1 lg:hidden">
        <Link
          to={backTarget}
          aria-label="Volver atrás"
          className="absolute left-0 flex h-10 w-10 items-center justify-center rounded-full text-xl font-bold text-auria-ink no-underline transition hover:bg-auria-card"
        >
          ←
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink">
          Confirmar operación
        </h1>
      </header>

      <header className="hidden items-center justify-between gap-3 pt-1 lg:flex">
        <h1 className="font-display text-[28px] leading-tight font-bold tracking-tight text-auria-ink lg:text-[30px]">
          Confirmar operación
        </h1>
        <Link
          to={backTarget}
          className="text-base font-bold text-auria-forest no-underline hover:underline"
        >
          ← Volver y editar
        </Link>
      </header>

      <div className="space-y-5 pt-2 lg:hidden">
        <dl className="divide-y divide-auria-border/80 border-t border-b border-auria-border/80 text-base tabular-nums">
          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">Operación</dt>
            <dd className="font-bold text-auria-ink">{title}</dd>
          </div>

          {isConversion && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Monedas</dt>
              <dd className="font-bold text-auria-ink">
                {currency} → {targetCurrency}
              </dd>
            </div>
          )}

          {recipientDisplay && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Destinatario</dt>
              <dd className="text-right font-bold text-auria-ink">
                <span>{recipientDisplay}</span>
                {inferredAlias && recipientDisplay !== inferredAlias && (
                  <span className="block font-mono text-xs font-medium text-auria-muted">
                    {inferredAlias}
                  </span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{baseAmountLabel}</dt>
            <dd className="font-bold text-auria-ink">{formattedBaseAmount}</dd>
          </div>

          {isConversion && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Cotización aplicada</dt>
              <dd className="font-semibold text-auria-ink">{formattedRate}</dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">
              Comisión ({(feeRate * 100).toFixed(0)}%)
            </dt>
            <dd className="font-semibold text-auria-ink">
              {(isAdd || isSend) && feeAmount === 0
                ? "Sin cargo"
                : formattedFeeAmount}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-4">
            <dt className="text-base font-bold text-auria-ink">
              {finalSummaryLabel}
            </dt>
            <dd className="text-2xl font-bold text-auria-forest">
              {finalSummaryValue}
            </dd>
          </div>
        </dl>

        {submitError && (
          <p
            role="alert"
            aria-live="polite"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {submitError}
          </p>
        )}

        <div className="space-y-3 pt-2">
          <Button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
            isLoading={isSubmitting}
            className="min-h-14 w-full rounded-full text-[17px] font-semibold"
          >
            {isSubmitting ? "Procesando..." : confirmButtonLabel}
          </Button>

          <button
            type="button"
            onClick={() => navigate(backTarget)}
            disabled={isSubmitting}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-transparent text-base font-semibold text-auria-ink transition hover:bg-auria-card disabled:pointer-events-none disabled:opacity-50"
          >
            Modificar datos
          </button>
        </div>
      </div>

      <Card className="hidden space-y-6 rounded-3xl border border-auria-border bg-auria-card p-8 shadow-2xs lg:block">
        <dl className="divide-y divide-auria-border/80 border-b border-auria-border/80 text-base tabular-nums">
          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">Operación</dt>
            <dd className="font-bold text-auria-ink">{title}</dd>
          </div>

          {isConversion && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Monedas</dt>
              <dd className="font-bold text-auria-ink">
                {currency} → {targetCurrency}
              </dd>
            </div>
          )}

          {recipientDisplay && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Destinatario</dt>
              <dd className="text-right font-bold text-auria-ink">
                <span>{recipientDisplay}</span>
                {inferredAlias && recipientDisplay !== inferredAlias && (
                  <span className="block font-mono text-xs font-medium text-auria-muted">
                    {inferredAlias}
                  </span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{baseAmountLabel}</dt>
            <dd className="font-bold text-auria-ink">{formattedBaseAmount}</dd>
          </div>

          {isConversion && (
            <div className="flex items-center justify-between gap-3 py-3.5">
              <dt className="text-auria-muted">Cotización aplicada</dt>
              <dd className="font-semibold text-auria-ink">{formattedRate}</dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">
              Comisión ({(feeRate * 100).toFixed(0)}%)
            </dt>
            <dd className="font-semibold text-auria-ink">
              {(isAdd || isSend) && feeAmount === 0
                ? "Sin cargo"
                : formattedFeeAmount}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-3 pt-4">
            <dt className="text-base font-bold text-auria-ink">
              {finalSummaryLabel}
            </dt>
            <dd className="text-2xl font-bold text-auria-forest">
              {finalSummaryValue}
            </dd>
          </div>
        </dl>

        {submitError && (
          <p
            role="alert"
            aria-live="polite"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {submitError}
          </p>
        )}

        <div className="space-y-3 pt-1">
          <Button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
            isLoading={isSubmitting}
            className="min-h-14 w-full rounded-full text-base font-semibold"
          >
            {isSubmitting ? "Procesando..." : confirmButtonLabel}
          </Button>

          <button
            type="button"
            onClick={() => navigate(backTarget)}
            disabled={isSubmitting}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-white text-base font-semibold text-auria-ink transition hover:bg-auria-cream disabled:pointer-events-none disabled:opacity-50"
          >
            Modificar datos
          </button>
        </div>
      </Card>
    </div>
  );
}
