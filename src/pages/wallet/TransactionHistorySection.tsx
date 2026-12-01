import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Button, Card } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode, TransactionItem } from "@/types/wallet";

type ResolvedTxType = "DEPOSIT" | "TRANSFER" | "BUY" | "SELL" | "CONVERT";

interface NormalizedRecentTransaction {
  id: string;
  title: string;
  operationLabel: string;
  subtitle: string;
  amount: number;
  currency: CurrencyCode;
  direction: "in" | "out";
  txType: ResolvedTxType;
  statusLabel: string;
  fromCurrency?: CurrencyCode;
  toCurrency?: CurrencyCode;
  amountDebited?: number;
  amountCredited?: number;
  exchangeRate?: number;
  counterparty?: string;
  timestamp: string;
  formattedShortDate: string;
  formattedFullDate: string;
}

const CURRENCY_CODES: CurrencyCode[] = [...SUPPORTED_CURRENCIES];

function isCurrencyCode(value: unknown): value is CurrencyCode {
  return (
    typeof value === "string" &&
    (CURRENCY_CODES as string[]).includes(value.toUpperCase())
  );
}

function getHistoryError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos cargar tus movimientos. Intentá nuevamente.";
  }

  if (error.status === 0) {
    return "No pudimos conectar con el servidor. Revisá tu conexión e intentá nuevamente.";
  }

  if (error.status === 401) {
    return "Tu sesión pudo haber expirado. Volvé a iniciar sesión para ver tu historial.";
  }

  return (
    error.message || "No pudimos cargar tus movimientos. Intentá nuevamente."
  );
}

function resolveTransactionType(rawType: string): ResolvedTxType {
  if (rawType.includes("deposit")) return "DEPOSIT";
  if (rawType.includes("transfer")) return "TRANSFER";
  if (rawType.includes("convert") || rawType.includes("exchange")) {
    return "CONVERT";
  }
  if (rawType.includes("sell")) return "SELL";
  if (rawType.includes("buy")) return "BUY";
  if (rawType.includes("send") || rawType.includes("debit")) return "TRANSFER";
  return "BUY";
}

function resolveDirection(
  txType: ResolvedTxType,
  rawType: string,
  rawDirection: string,
  rawRecord: Record<string, unknown>,
  numericAmount: number,
  currentUserEmail?: string,
): "in" | "out" {
  const combined = `${rawType} ${rawDirection}`.toLowerCase();

  if (txType === "DEPOSIT") return "in";

  if (txType === "TRANSFER") {
    const debitedVal = Number(
      rawRecord.amountDebited ?? rawRecord.debitAmount ?? 0,
    );
    const creditedVal = Number(
      rawRecord.amountCredited ?? rawRecord.creditAmount ?? 0,
    );
    if (creditedVal > 0 && debitedVal <= 0) return "in";
    if (debitedVal > 0 && creditedVal <= 0) return "out";

    if (
      combined.includes("credit") ||
      combined.includes("in") ||
      combined.includes("recep") ||
      combined.includes("incoming")
    ) {
      return "in";
    }
    if (
      combined.includes("debit") ||
      combined.includes("out") ||
      combined.includes("send") ||
      combined.includes("outgoing") ||
      numericAmount < 0
    ) {
      return "out";
    }

    const normalizedUserEmail = currentUserEmail?.trim().toLowerCase();
    const recipientCandidates = [
      rawRecord.recipientEmail,
      rawRecord.toEmail,
      rawRecord.receiverEmail,
      rawRecord.destinationEmail,
    ]
      .filter((val): val is string => typeof val === "string")
      .map((val) => val.trim().toLowerCase());

    const senderCandidates = [
      rawRecord.senderEmail,
      rawRecord.fromEmail,
      rawRecord.originEmail,
    ]
      .filter((val): val is string => typeof val === "string")
      .map((val) => val.trim().toLowerCase());

    if (normalizedUserEmail) {
      if (recipientCandidates.includes(normalizedUserEmail)) return "in";
      if (senderCandidates.includes(normalizedUserEmail)) return "out";
    }

    if (senderCandidates.length > 0 && recipientCandidates.length === 0) {
      return "in";
    }

    return "out";
  }

  if (txType === "SELL") return "out";

  if (
    combined.includes("out") ||
    combined.includes("debit") ||
    combined.includes("withdraw") ||
    numericAmount < 0
  ) {
    return "out";
  }

  return "in";
}

function extractNumericAmount(rawRecord: Record<string, unknown>): number {
  const candidates = [
    rawRecord.amount,
    rawRecord.value,
    rawRecord.sentAmount,
    rawRecord.transferAmount,
    rawRecord.amountDebited,
    rawRecord.debitAmount,
    rawRecord.amountCredited,
    rawRecord.creditAmount,
    rawRecord.netAmount,
    rawRecord.totalAmount,
    rawRecord.grossAmount,
  ];

  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === "") {
      continue;
    }
    const parsed = Number(candidate);
    if (Number.isFinite(parsed) && parsed !== 0) {
      return parsed;
    }
  }

  return 0;
}

function pickFirstString(
  rawRecord: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const val = rawRecord[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

function pickOptionalNumber(
  rawRecord: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const val = rawRecord[key];
    if (val === null || val === undefined || val === "") continue;
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function formatStatusLabel(rawStatus?: string): string {
  if (!rawStatus) return "Completada";
  const normalized = rawStatus.trim().toLowerCase();
  if (normalized === "completed" || normalized === "success") {
    return "Completada";
  }
  if (normalized === "pending" || normalized === "processing") {
    return "Pendiente";
  }
  if (normalized === "failed" || normalized === "rejected") {
    return "Fallida";
  }
  return rawStatus.trim();
}

function formatShortDate(rawDate?: string): string {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
  }).format(parsed);
}

function formatFullDate(rawDate?: string): string {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function normalizeRecentTransaction(
  item: TransactionItem,
  index: number,
  currentUserEmail?: string,
): NormalizedRecentTransaction {
  const rawRecord = item as TransactionItem & Record<string, unknown>;
  const rawType = String(rawRecord.type ?? "").toLowerCase();
  const rawDirection = String(rawRecord.direction ?? "").toLowerCase();
  const numericAmount = extractNumericAmount(rawRecord);
  const txType = resolveTransactionType(rawType);
  const direction = resolveDirection(
    txType,
    rawType,
    rawDirection,
    rawRecord,
    numericAmount,
    currentUserEmail,
  );

  const fromCurrencyRaw =
    typeof rawRecord.fromCurrency === "string"
      ? rawRecord.fromCurrency.trim().toUpperCase()
      : "";
  const toCurrencyRaw =
    typeof rawRecord.toCurrency === "string"
      ? rawRecord.toCurrency.trim().toUpperCase()
      : "";
  const explicitCurrencyRaw =
    typeof rawRecord.currency === "string"
      ? rawRecord.currency.trim().toUpperCase()
      : "";

  const fromCurrency = isCurrencyCode(fromCurrencyRaw)
    ? fromCurrencyRaw
    : undefined;
  const toCurrency = isCurrencyCode(toCurrencyRaw) ? toCurrencyRaw : undefined;

  const resolvedCurrencyCandidate = explicitCurrencyRaw
    ? explicitCurrencyRaw
    : txType === "CONVERT" && toCurrency
      ? toCurrency
      : txType === "SELL" && fromCurrency
        ? fromCurrency
        : direction === "out" && fromCurrency
          ? fromCurrency
          : toCurrency || fromCurrency || "ARS";

  const currency: CurrencyCode = isCurrencyCode(resolvedCurrencyCandidate)
    ? resolvedCurrencyCandidate
    : "ARS";

  const amountDebited = pickOptionalNumber(rawRecord, [
    "amountDebited",
    "debitAmount",
  ]);
  const amountCredited = pickOptionalNumber(rawRecord, [
    "amountCredited",
    "creditAmount",
  ]);
  const exchangeRate = pickOptionalNumber(rawRecord, ["exchangeRate", "rate"]);

  const displayAmount =
    txType === "CONVERT" && amountCredited && amountCredited > 0
      ? amountCredited
      : direction === "in" && amountCredited && amountCredited > 0
        ? amountCredited
        : direction === "out" && amountDebited && amountDebited > 0
          ? amountDebited
          : Math.abs(numericAmount);

  const pairLabel =
    fromCurrency && toCurrency ? `${fromCurrency} → ${toCurrency}` : currency;

  const counterpartyText =
    direction === "in"
      ? pickFirstString(rawRecord, [
          "senderEmail",
          "senderAlias",
          "fromEmail",
          "counterparty",
        ])
      : pickFirstString(rawRecord, [
          "recipientEmail",
          "recipientAlias",
          "toEmail",
          "counterparty",
        ]);

  const operationLabel =
    txType === "DEPOSIT"
      ? "Ingreso en billetera"
      : txType === "TRANSFER"
        ? direction === "in"
          ? counterpartyText
            ? `Recibido de ${counterpartyText}`
            : "Dinero recibido"
          : counterpartyText
            ? `Enviado a ${counterpartyText}`
            : "Envío de dinero"
        : txType === "CONVERT"
          ? "Conversión de moneda"
          : txType === "SELL"
            ? "Venta de moneda"
            : "Compra de moneda";

  const title =
    txType === "CONVERT"
      ? `Conversión · ${pairLabel}`
      : `${operationLabel} · ${currency}`;

  const statusLabel = formatStatusLabel(pickFirstString(rawRecord, ["status"]));
  const timestamp =
    (typeof rawRecord.createdAt === "string" && rawRecord.createdAt) ||
    (typeof rawRecord.date === "string" && rawRecord.date) ||
    "";

  const shortDate = formatShortDate(timestamp);
  const subtitle =
    txType === "CONVERT" && fromCurrency && amountDebited && amountDebited > 0
      ? [
          `Desde ${formatCurrencyAmount(amountDebited, fromCurrency)}`,
          shortDate,
        ]
          .filter(Boolean)
          .join(" · ")
      : shortDate || statusLabel;

  const id =
    (typeof rawRecord.id === "string" && rawRecord.id) ||
    (typeof rawRecord.id === "number" && String(rawRecord.id)) ||
    (typeof rawRecord.transactionId === "string" && rawRecord.transactionId) ||
    `recent-tx-${index}`;

  return {
    id,
    title,
    operationLabel,
    subtitle,
    amount: displayAmount,
    currency,
    direction,
    txType,
    statusLabel,
    fromCurrency,
    toCurrency,
    amountDebited,
    amountCredited,
    exchangeRate,
    counterparty: counterpartyText,
    timestamp,
    formattedShortDate: shortDate,
    formattedFullDate: formatFullDate(timestamp),
  };
}

export function TransactionHistorySection() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<
    NormalizedRecentTransaction[] | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] =
    useState<NormalizedRecentTransaction | null>(null);
  const [copiedTxId, setCopiedTxId] = useState(false);

  const loadRecentTransactions = useCallback(async (userEmail?: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const items = await walletService.getTransactions({
        limit: 5,
        offset: 0,
      });
      setTransactions(
        items
          .slice(0, 5)
          .map((item, index) =>
            normalizeRecentTransaction(item, index, userEmail),
          ),
      );
    } catch (requestError) {
      setTransactions(null);
      setError(getHistoryError(requestError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    walletService
      .getTransactions({ limit: 5, offset: 0 })
      .then((items) => {
        if (!isActive) return;
        setTransactions(
          items
            .slice(0, 5)
            .map((item, index) =>
              normalizeRecentTransaction(item, index, user?.email),
            ),
        );
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (!isActive) return;
        setTransactions(null);
        setError(getHistoryError(requestError));
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [user?.email]);

  useEffect(() => {
    if (!selectedTransaction) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedTransaction(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedTransaction]);

  const handleCopyTransactionId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedTxId(true);
      window.setTimeout(() => setCopiedTxId(false), 2000);
    } catch {
      // Ignora silenciosamente si el navegador bloquea el portapapeles
    }
  };

  return (
    <section
      aria-labelledby="history-heading"
      className="space-y-3 lg:space-y-2"
    >
      <div className="flex items-center justify-between">
        <h2 id="history-heading" className="text-lg font-bold text-auria-ink">
          Últimas transacciones
        </h2>
        <Link
          to="/transactions"
          className="text-xs font-semibold text-auria-forest transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
        >
          Ver todo
        </Link>
      </div>

      {isLoading ? (
        <div
          className="space-y-2.5 lg:space-y-1.5"
          role="status"
          aria-busy="true"
          aria-label="Cargando historial de transacciones"
        >
          {[0, 1, 2].map((skeletonIndex) => (
            <div
              key={skeletonIndex}
              className="h-14 animate-pulse rounded-xl bg-auria-card/70 lg:h-12"
            />
          ))}
        </div>
      ) : error ? (
        <Card className="border border-auria-border bg-auria-card p-4 shadow-xs lg:p-3.5">
          <div role="alert" aria-live="polite">
            <h3 className="text-sm font-semibold text-auria-ink">
              No pudimos cargar el historial
            </h3>
            <p className="mt-1 text-xs text-auria-muted">{error}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            className="mt-3 min-h-10 w-full rounded-xl text-xs font-semibold lg:mt-2.5 lg:min-h-9"
            onClick={() => void loadRecentTransactions(user?.email)}
          >
            Reintentar
          </Button>
        </Card>
      ) : !transactions || transactions.length === 0 ? (
        <p className="py-1 text-xs font-medium text-auria-muted lg:text-[13px]">
          Todavía no hay movimientos registrados
        </p>
      ) : (
        <ul
          className="divide-y divide-auria-border/70 border-y border-auria-border/70"
          aria-label="Últimas transacciones"
        >
          {transactions.map((tx) => {
            const isIncoming = tx.direction === "in";

            return (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => {
                    setCopiedTxId(false);
                    setSelectedTransaction(tx);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-1.5 py-3 text-left transition hover:bg-auria-card/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:px-2 lg:py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-auria-lime/35 text-xs font-bold text-auria-forest lg:h-10 lg:w-10 lg:text-sm"
                    >
                      {tx.txType === "CONVERT" ? "⇄" : isIncoming ? "↓" : "↑"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-auria-ink">
                        {tx.title}
                      </p>
                      {tx.subtitle && (
                        <p className="text-xs text-auria-muted">
                          {tx.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <p
                    className={`shrink-0 text-sm font-semibold tracking-tight whitespace-nowrap tabular-nums ${
                      isIncoming ? "text-auria-forest" : "text-auria-ink"
                    }`}
                  >
                    {tx.txType === "CONVERT" ? "" : isIncoming ? "+" : "-"}
                    {formatCurrencyAmount(tx.amount, tx.currency)}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedTransaction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="recent-tx-summary-title"
          onClick={() => setSelectedTransaction(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md space-y-5 rounded-3xl border border-auria-border bg-auria-card p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-auria-lime-soft px-3 py-1 text-xs font-bold text-auria-forest">
                  {selectedTransaction.statusLabel}
                </span>
                <h3
                  id="recent-tx-summary-title"
                  className="font-display mt-2 text-xl font-bold text-auria-ink"
                >
                  Resumen del movimiento
                </h3>
              </div>

              <button
                type="button"
                aria-label="Cerrar resumen"
                onClick={() => setSelectedTransaction(null)}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-auria-border text-sm font-bold text-auria-ink transition hover:bg-auria-cream"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl bg-auria-lime-soft/60 px-4 py-4 text-center">
              <p className="text-xs font-semibold text-auria-muted">
                {selectedTransaction.operationLabel}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-auria-forest tabular-nums">
                {selectedTransaction.txType === "CONVERT"
                  ? ""
                  : selectedTransaction.direction === "in"
                    ? "+"
                    : "-"}
                {formatCurrencyAmount(
                  selectedTransaction.amount,
                  selectedTransaction.currency,
                )}
              </p>
            </div>

            <dl className="divide-y divide-auria-border/70 border-y border-auria-border/70 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-auria-muted">Operación</dt>
                <dd className="font-semibold text-auria-ink">
                  {selectedTransaction.operationLabel}
                </dd>
              </div>

              {selectedTransaction.counterparty && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-auria-muted">
                    {selectedTransaction.direction === "in" ? "De" : "Para"}
                  </dt>
                  <dd className="truncate font-semibold text-auria-ink">
                    {selectedTransaction.counterparty}
                  </dd>
                </div>
              )}

              {selectedTransaction.txType === "CONVERT" &&
                selectedTransaction.fromCurrency &&
                selectedTransaction.toCurrency && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-auria-muted">Monedas</dt>
                    <dd className="font-semibold text-auria-ink">
                      {selectedTransaction.fromCurrency} →{" "}
                      {selectedTransaction.toCurrency}
                    </dd>
                  </div>
                )}

              {selectedTransaction.fromCurrency &&
                typeof selectedTransaction.amountDebited === "number" &&
                selectedTransaction.amountDebited > 0 && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-auria-muted">Monto debitado</dt>
                    <dd className="font-semibold text-auria-ink">
                      {formatCurrencyAmount(
                        selectedTransaction.amountDebited,
                        selectedTransaction.fromCurrency,
                      )}
                    </dd>
                  </div>
                )}

              {selectedTransaction.toCurrency &&
                typeof selectedTransaction.amountCredited === "number" &&
                selectedTransaction.amountCredited > 0 && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-auria-muted">Monto acreditado</dt>
                    <dd className="font-semibold text-auria-forest">
                      {formatCurrencyAmount(
                        selectedTransaction.amountCredited,
                        selectedTransaction.toCurrency,
                      )}
                    </dd>
                  </div>
                )}

              {typeof selectedTransaction.exchangeRate === "number" &&
                selectedTransaction.exchangeRate > 0 &&
                selectedTransaction.exchangeRate !== 1 &&
                selectedTransaction.fromCurrency &&
                selectedTransaction.toCurrency && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-auria-muted">Cotización aplicada</dt>
                    <dd className="font-semibold text-auria-ink">
                      1 {selectedTransaction.fromCurrency} ={" "}
                      {selectedTransaction.exchangeRate >= 1
                        ? selectedTransaction.exchangeRate.toFixed(2)
                        : selectedTransaction.exchangeRate.toFixed(6)}{" "}
                      {selectedTransaction.toCurrency}
                    </dd>
                  </div>
                )}

              {selectedTransaction.formattedFullDate && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-auria-muted">Fecha y hora</dt>
                  <dd className="font-semibold text-auria-ink">
                    {selectedTransaction.formattedFullDate}
                  </dd>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="shrink-0 text-auria-muted">ID de operación</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-mono text-xs font-semibold text-auria-ink">
                    {selectedTransaction.id}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyTransactionId(selectedTransaction.id)
                    }
                    className="shrink-0 cursor-pointer rounded-full border border-auria-border bg-white px-2.5 py-0.5 text-[11px] font-bold text-auria-forest transition hover:bg-auria-cream"
                  >
                    {copiedTxId ? "¡Copiado!" : "Copiar"}
                  </button>
                </dd>
              </div>
            </dl>

            <Button
              type="button"
              onClick={() => setSelectedTransaction(null)}
              className="min-h-12 w-full rounded-full text-sm font-semibold"
            >
              Cerrar
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
