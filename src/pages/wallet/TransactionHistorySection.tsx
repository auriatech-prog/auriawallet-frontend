import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Button, Card } from "@/components/ui";
import { formatCurrencyAmount, isSupportedCurrency } from "@/config/currencies";
import { ApiError } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode, TransactionItem } from "@/types/wallet";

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

function resolveItemCurrency(item: TransactionItem): CurrencyCode {
  const normalizedType = item.type?.toLowerCase() ?? "";
  const candidate =
    item.currency ??
    (normalizedType === "convert"
      ? (item.toCurrency ?? item.fromCurrency)
      : normalizedType === "sell"
        ? (item.fromCurrency ?? item.toCurrency)
        : (item.toCurrency ?? item.fromCurrency));

  return isSupportedCurrency(candidate ?? "")
    ? (candidate as CurrencyCode)
    : "ARS";
}

function resolveItemAmount(item: TransactionItem): number {
  const rawCandidate =
    item.amount ?? item.amountCredited ?? item.amountDebited ?? 0;
  const parsed = Number(rawCandidate);
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function getTransactionTitle(
  item: TransactionItem,
  currency: CurrencyCode,
): string {
  const normalizedType = item.type?.toLowerCase() ?? "";

  if (normalizedType === "buy") {
    return `Compra · ${currency}`;
  }

  if (normalizedType === "sell") {
    return `Venta · ${currency}`;
  }

  if (normalizedType === "convert") {
    if (item.fromCurrency && item.toCurrency) {
      return `Conversión · ${item.fromCurrency} → ${item.toCurrency}`;
    }
    return `Conversión · ${currency}`;
  }

  return item.type || `Movimiento · ${currency}`;
}

function formatTransactionDate(dateString?: string): string {
  if (!dateString) return "";
  const parsedDate = new Date(dateString ?? "");
  if (Number.isNaN(parsedDate.getTime())) {
    return dateString;
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
  }).format(parsedDate);
}

export function TransactionHistorySection() {
  const [transactions, setTransactions] = useState<TransactionItem[] | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshTransactions = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const items = await walletService.getTransactions({
        limit: 5,
        offset: 0,
      });
      setTransactions(items);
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
        setTransactions(items);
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
  }, []);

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
            onClick={() => void refreshTransactions()}
          >
            Reintentar
          </Button>
        </Card>
      ) : !transactions || transactions.length === 0 ? (
        <Card className="border border-auria-border bg-auria-card p-5 shadow-xs lg:p-4">
          <h3 className="text-sm font-semibold text-auria-ink">
            Todavía no hay movimientos registrados
          </h3>
          <p className="mt-1 text-xs text-auria-muted">
            Cuando compres, vendas o conviertas divisas, vas a ver tus últimos
            movimientos acá.
          </p>
        </Card>
      ) : (
        <ul
          className="divide-y divide-auria-border/70 border-y border-auria-border/70"
          aria-label="Últimas transacciones"
        >
          {transactions.slice(0, 5).map((item, index) => {
            const currency = resolveItemCurrency(item);
            const amount = resolveItemAmount(item);
            const formattedDate = formatTransactionDate(item.createdAt);

            return (
              <li
                key={item.id ?? item.transactionId ?? `recent-tx-${index}`}
                className="flex items-center justify-between gap-3 py-3 lg:py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-auria-ink">
                    {getTransactionTitle(item, currency)}
                  </p>
                  {formattedDate && (
                    <p className="text-xs text-auria-muted">{formattedDate}</p>
                  )}
                </div>

                <p className="shrink-0 text-sm font-semibold tracking-tight text-auria-ink tabular-nums">
                  {formatCurrencyAmount(amount, currency)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
