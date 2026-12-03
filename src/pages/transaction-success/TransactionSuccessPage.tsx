import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button, Card } from "@/components/ui";
import { formatCurrencyAmount } from "@/config/currencies";
import { useAuth } from "@/hooks/useAuth";
import type { CurrencyCode } from "@/types/wallet";

interface SuccessState {
  transactionId?: string;
  operationType?: "convert" | "send" | "add" | "buy" | "sell" | string;
  title?: string;
  currency?: CurrencyCode;
  targetCurrency?: CurrencyCode;
  amount?: number;
  totalDebit?: number;
  convertedAmount?: number;
  feeAmount?: number;
  rate?: number;
  recipient?: string;
  recipientEmail?: string;
  recipientName?: string;
  recipientAlias?: string;
  note?: string;
}

interface EmailNotice {
  type: "success" | "error";
  message: string;
}

export function TransactionSuccessPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const state = (location.state as SuccessState | null) ?? null;

  const [isSendingReceipt, setIsSendingReceipt] = useState(false);
  const [emailNotice, setEmailNotice] = useState<EmailNotice | null>(null);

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
  const convertedAmount =
    typeof state?.convertedAmount === "number" && state.convertedAmount >= 0
      ? state.convertedAmount
      : amount;
  const feeAmount =
    typeof state?.feeAmount === "number" && state.feeAmount >= 0
      ? state.feeAmount
      : 0;

  const totalDebitAmount = isSend
    ? typeof state?.totalDebit === "number" && state.totalDebit >= 0
      ? state.totalDebit
      : amount
    : amount;

  const resultCurrency = isConversion ? targetCurrency : currency;

  const formattedBaseAmount = formatCurrencyAmount(amount, currency);
  const formattedTotalDebitAmount = formatCurrencyAmount(
    totalDebitAmount,
    currency,
  );
  const formattedFeeAmount = formatCurrencyAmount(feeAmount, resultCurrency);
  const formattedFinalAmount = formatCurrencyAmount(
    convertedAmount,
    resultCurrency,
  );

  const heroAmountDisplay = isSend
    ? formattedTotalDebitAmount
    : formattedFinalAmount;

  const baseAmountLabel = isSend
    ? "Importe"
    : isAdd
      ? "Monto"
      : "Total debitado";

  const finalRowLabel = isSend ? "Total" : "Total acreditado";
  const finalRowValue = isSend
    ? formattedTotalDebitAmount
    : formattedFinalAmount;

  const recipientDisplay =
    state?.recipientName || state?.recipientEmail || state?.recipient;

  const operationPayload = {
    transactionId: state?.transactionId,
    operationType,
    title,
    currency,
    targetCurrency,
    amount,
    totalDebit: isSend ? totalDebitAmount : undefined,
    convertedAmount,
    feeAmount,
    rate: state?.rate,
    recipient: state?.recipientEmail || state?.recipient,
    recipientEmail: state?.recipientEmail,
    recipientName: state?.recipientName,
    recipientAlias: state?.recipientAlias,
    note: state?.note,
  };

  const handleSendReceiptByEmail = async () => {
    const recipientEmail = user?.email?.trim() || "";
    if (!recipientEmail) {
      setEmailNotice({
        type: "error",
        message: "No encontramos un correo asociado a tu cuenta.",
      });
      return;
    }

    const txId =
      state?.transactionId?.trim() || `tx-${Date.now().toString(36)}`;
    const feeDisplay =
      (isAdd || isSend) && feeAmount === 0 ? "Sin cargo" : formattedFeeAmount;
    const subject = `Comprobante de operación · ${title} (${heroAmountDisplay})`;
    const text = [
      `¡Operación realizada! - ${title}`,
      `ID de transacción: ${txId}`,
      isConversion ? `Monedas: ${currency} -> ${targetCurrency}` : null,
      recipientDisplay ? `Destinatario: ${recipientDisplay}` : null,
      `${baseAmountLabel}: ${formattedBaseAmount}`,
      `Comisión: ${feeDisplay}`,
      `${finalRowLabel}: ${finalRowValue}`,
    ]
      .filter(Boolean)
      .join("\n");

    const html = `
      <div style="font-family: sans-serif; color: #141414; line-height: 1.5;">
        <h2>¡Operación realizada! — ${title}</h2>
        <p><strong>Monto principal:</strong> ${heroAmountDisplay}</p>
        <p><strong>ID de transacción:</strong> ${txId}</p>
        ${isConversion ? `<p><strong>Monedas:</strong> ${currency} → ${targetCurrency}</p>` : ""}
        ${recipientDisplay ? `<p><strong>Destinatario:</strong> ${recipientDisplay}</p>` : ""}
        <p><strong>${baseAmountLabel}:</strong> ${formattedBaseAmount}</p>
        <p><strong>Comisión:</strong> ${feeDisplay}</p>
        <p><strong>${finalRowLabel}:</strong> ${finalRowValue}</p>
      </div>
    `.trim();

    setIsSendingReceipt(true);
    setEmailNotice(null);

    try {
      const response = await fetch("/api/transaction-receipt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          transactionId: txId,
          recipientEmail,
          subject,
          text,
          html,
        }),
      });

      if (!response.ok) {
        setEmailNotice({
          type: "error",
          message: "No pudimos enviar el email. Intentá nuevamente.",
        });
        return;
      }

      setEmailNotice({
        type: "success",
        message: `Email enviado a ${recipientEmail}.`,
      });
    } catch {
      setEmailNotice({
        type: "error",
        message: "No pudimos enviar el email. Intentá nuevamente.",
      });
    } finally {
      setIsSendingReceipt(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-110 space-y-6 pt-4 pb-8 lg:max-w-4xl lg:pt-2 lg:pb-4">
      <div className="flex flex-col items-center space-y-3 text-center lg:hidden">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-auria-lime text-2xl font-bold text-auria-forest"
        >
          ✓
        </div>

        <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink">
          ¡Operación realizada!
        </h1>

        <p className="rounded-xl bg-auria-lime-soft px-5 py-2 text-3xl font-bold tracking-tight text-auria-forest tabular-nums">
          {heroAmountDisplay}
        </p>
      </div>

      <div className="space-y-5 lg:hidden">
        <dl className="divide-y divide-auria-border/80 border-t border-b border-auria-border/80 text-base tabular-nums">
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
                {state?.recipientAlias && (
                  <span className="block font-mono text-xs font-medium text-auria-muted">
                    {state.recipientAlias}
                  </span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{baseAmountLabel}</dt>
            <dd className="font-bold text-auria-ink">{formattedBaseAmount}</dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">Comisión</dt>
            <dd className="font-semibold text-auria-ink">
              {(isAdd || isSend) && feeAmount === 0
                ? "Sin cargo"
                : formattedFeeAmount}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{finalRowLabel}</dt>
            <dd className="font-bold text-auria-forest">{finalRowValue}</dd>
          </div>
        </dl>

        <div className="space-y-3 pt-2">
          <Button
            type="button"
            onClick={() =>
              navigate("/operations", {
                state: { lastOperation: operationPayload },
              })
            }
            className="min-h-14 w-full rounded-full text-[17px] font-semibold"
          >
            Nueva operación
          </Button>

          <button
            type="button"
            onClick={() => navigate("/wallet")}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-transparent text-base font-semibold text-auria-ink transition hover:bg-auria-card"
          >
            Ir a Inicio
          </button>

          <button
            type="button"
            disabled={isSendingReceipt}
            onClick={() => void handleSendReceiptByEmail()}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-transparent text-base font-semibold text-auria-forest transition hover:bg-auria-card disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSendingReceipt
              ? "Enviando email…"
              : "Enviar comprobante por email"}
          </button>

          {emailNotice && (
            <p
              role={emailNotice.type === "error" ? "alert" : "status"}
              className={`text-center text-sm font-medium ${
                emailNotice.type === "error"
                  ? "text-red-600"
                  : "text-auria-forest"
              }`}
            >
              {emailNotice.message}
            </p>
          )}
        </div>
      </div>

      <Card className="hidden space-y-6 rounded-3xl border border-auria-border bg-auria-card p-8 shadow-2xs lg:block">
        <div className="flex flex-col items-center space-y-3 text-center">
          <div
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-auria-lime text-2xl font-bold text-auria-forest"
          >
            ✓
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[28px]">
            ¡Operación realizada!
          </h1>
          <p className="rounded-xl bg-auria-lime-soft px-6 py-2.5 text-3xl font-bold tracking-tight text-auria-forest tabular-nums lg:text-4xl">
            {heroAmountDisplay}
          </p>
        </div>

        <dl className="divide-y divide-auria-border/80 border-t border-b border-auria-border/80 text-base tabular-nums">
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
                {state?.recipientAlias && (
                  <span className="block font-mono text-xs font-medium text-auria-muted">
                    {state.recipientAlias}
                  </span>
                )}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{baseAmountLabel}</dt>
            <dd className="font-bold text-auria-ink">{formattedBaseAmount}</dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">Comisión</dt>
            <dd className="font-semibold text-auria-ink">
              {(isAdd || isSend) && feeAmount === 0
                ? "Sin cargo"
                : formattedFeeAmount}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-auria-muted">{finalRowLabel}</dt>
            <dd className="text-lg font-bold text-auria-forest">
              {finalRowValue}
            </dd>
          </div>
        </dl>

        <div className="space-y-3 pt-1">
          <Button
            type="button"
            onClick={() =>
              navigate("/operations", {
                state: { lastOperation: operationPayload },
              })
            }
            className="min-h-14 w-full rounded-full text-base font-semibold"
          >
            Nueva operación
          </Button>

          <button
            type="button"
            onClick={() => navigate("/wallet")}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-white text-base font-semibold text-auria-ink transition hover:bg-auria-cream"
          >
            Ir a Inicio
          </button>

          <button
            type="button"
            disabled={isSendingReceipt}
            onClick={() => void handleSendReceiptByEmail()}
            className="min-h-12 w-full cursor-pointer rounded-full border border-auria-border bg-white text-base font-semibold text-auria-forest transition hover:bg-auria-cream disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSendingReceipt
              ? "Enviando email…"
              : "Enviar comprobante por email"}
          </button>

          {emailNotice && (
            <p
              role={emailNotice.type === "error" ? "alert" : "status"}
              className={`text-center text-sm font-medium ${
                emailNotice.type === "error"
                  ? "text-red-600"
                  : "text-auria-forest"
              }`}
            >
              {emailNotice.message}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
