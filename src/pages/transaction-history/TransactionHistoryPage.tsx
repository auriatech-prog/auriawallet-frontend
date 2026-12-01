import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  SUPPORTED_CURRENCIES,
  formatCurrencyAmount,
} from "@/config/currencies";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/services/apiClient";
import { walletService } from "@/services/walletService";
import type { CurrencyCode } from "@/types/wallet";

type CurrencyFilter = "ALL" | CurrencyCode;
type TransactionTypeFilter =
  | "ALL"
  | "DEPOSIT"
  | "TRANSFER"
  | "BUY"
  | "SELL"
  | "CONVERT";
type DateRangeFilter = "ALL" | "7D" | "30D" | "THIS_MONTH" | "CUSTOM";
type OpenDropdown = "TYPE" | "CURRENCY" | "DATE" | null;

type ResolvedTxType = Exclude<TransactionTypeFilter, "ALL">;

interface NormalizedTransaction {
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
  parsedDate: Date | null;
}

const PAGE_SIZE = 20;
const CURRENCY_CODES: CurrencyCode[] = [...SUPPORTED_CURRENCIES];

const TYPE_FILTER_OPTIONS: { value: TransactionTypeFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "DEPOSIT", label: "Ingreso" },
  { value: "TRANSFER", label: "Transferencia (Envío / Recibido)" },
  { value: "BUY", label: "Compra" },
  { value: "SELL", label: "Venta" },
  { value: "CONVERT", label: "Conversión" },
];

const DATE_FILTER_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: "ALL", label: "Todo el historial" },
  { value: "7D", label: "Últimos 7 días" },
  { value: "30D", label: "Últimos 30 días" },
  { value: "THIS_MONTH", label: "Este mes" },
  { value: "CUSTOM", label: "Rango personalizado" },
];

function isCurrencyCode(value: unknown): value is CurrencyCode {
  return (
    typeof value === "string" &&
    (CURRENCY_CODES as string[]).includes(value.toUpperCase())
  );
}

function getTransactionsError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos cargar el historial de transacciones. Intentá nuevamente.";
  }

  if (error.status === 0) {
    return "No pudimos conectar con el servidor. Revisá tu conexión e intentá nuevamente.";
  }

  if (error.status === 401) {
    return "Tu sesión pudo haber expirado. Volvé a iniciar sesión para ver tu historial.";
  }

  if (error.status === 404) {
    return "El historial de transacciones todavía no está disponible en el servidor.";
  }

  return (
    error.message ||
    "No pudimos cargar el historial de transacciones. Intentá nuevamente."
  );
}

function formatTransactionDate(rawDate: string): string {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate;
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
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

function resolveTransactionType(rawType: string): ResolvedTxType {
  if (rawType.includes("deposit")) {
    return "DEPOSIT";
  }

  if (rawType.includes("transfer")) {
    return "TRANSFER";
  }

  if (rawType.includes("convert") || rawType.includes("exchange")) {
    return "CONVERT";
  }

  if (rawType.includes("sell")) {
    return "SELL";
  }

  if (rawType.includes("buy")) {
    return "BUY";
  }

  if (rawType.includes("send") || rawType.includes("debit")) {
    return "TRANSFER";
  }

  return "BUY";
}

function resolveDirection(
  txType: ResolvedTxType,
  rawType: string,
  rawDirection: string,
  item: Record<string, unknown>,
  numericAmount: number,
  currentUserEmail?: string,
): "in" | "out" {
  const combined = `${rawType} ${rawDirection}`.toLowerCase();

  if (txType === "DEPOSIT") {
    return "in";
  }

  if (txType === "TRANSFER") {
    const debitedVal = Number(item.amountDebited ?? item.debitAmount ?? 0);
    const creditedVal = Number(item.amountCredited ?? item.creditAmount ?? 0);
    if (creditedVal > 0 && debitedVal <= 0) {
      return "in";
    }
    if (debitedVal > 0 && creditedVal <= 0) {
      return "out";
    }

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
      item.recipientEmail,
      item.toEmail,
      item.receiverEmail,
      item.destinationEmail,
    ]
      .filter((val): val is string => typeof val === "string")
      .map((val) => val.trim().toLowerCase());

    const senderCandidates = [
      item.senderEmail,
      item.fromEmail,
      item.originEmail,
    ]
      .filter((val): val is string => typeof val === "string")
      .map((val) => val.trim().toLowerCase());

    if (normalizedUserEmail) {
      if (recipientCandidates.includes(normalizedUserEmail)) {
        return "in";
      }
      if (senderCandidates.includes(normalizedUserEmail)) {
        return "out";
      }
    }

    if (senderCandidates.length > 0 && recipientCandidates.length === 0) {
      return "in";
    }

    return "out";
  }

  if (txType === "SELL") {
    return "out";
  }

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

function extractNumericAmount(item: Record<string, unknown>): number {
  const candidates = [
    item.amount,
    item.value,
    item.sentAmount,
    item.transferAmount,
    item.amountDebited,
    item.debitAmount,
    item.amountCredited,
    item.creditAmount,
    item.netAmount,
    item.totalAmount,
    item.grossAmount,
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
  item: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const val = item[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

function pickOptionalNumber(
  item: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const val = item[key];
    if (val === null || val === undefined || val === "") continue;
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function normalizeTransactions(
  rawResponse: unknown,
  currentUserEmail?: string,
): NormalizedTransaction[] {
  const candidateList = Array.isArray(rawResponse)
    ? rawResponse
    : rawResponse &&
        typeof rawResponse === "object" &&
        Array.isArray((rawResponse as { items?: unknown }).items)
      ? (rawResponse as { items: unknown[] }).items
      : rawResponse &&
          typeof rawResponse === "object" &&
          Array.isArray(
            (rawResponse as { transactions?: unknown }).transactions,
          )
        ? (rawResponse as { transactions: unknown[] }).transactions
        : [];

  return candidateList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((item, index) => {
      const rawType = String(item.type ?? "").toLowerCase();
      const rawDirection = String(item.direction ?? "").toLowerCase();
      const numericAmount = extractNumericAmount(item);
      const txType = resolveTransactionType(rawType);
      const direction = resolveDirection(
        txType,
        rawType,
        rawDirection,
        item,
        numericAmount,
        currentUserEmail,
      );

      const fromCurrencyRaw =
        typeof item.fromCurrency === "string"
          ? item.fromCurrency.trim().toUpperCase()
          : "";
      const toCurrencyRaw =
        typeof item.toCurrency === "string"
          ? item.toCurrency.trim().toUpperCase()
          : "";
      const explicitCurrencyRaw =
        typeof item.currency === "string"
          ? item.currency.trim().toUpperCase()
          : "";

      const fromCurrency = isCurrencyCode(fromCurrencyRaw)
        ? fromCurrencyRaw
        : undefined;
      const toCurrency = isCurrencyCode(toCurrencyRaw)
        ? toCurrencyRaw
        : undefined;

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

      const amountDebited = pickOptionalNumber(item, [
        "amountDebited",
        "debitAmount",
      ]);
      const amountCredited = pickOptionalNumber(item, [
        "amountCredited",
        "creditAmount",
      ]);
      const exchangeRate = pickOptionalNumber(item, ["exchangeRate", "rate"]);

      const displayAmount =
        txType === "CONVERT" && amountCredited && amountCredited > 0
          ? amountCredited
          : direction === "in" && amountCredited && amountCredited > 0
            ? amountCredited
            : direction === "out" && amountDebited && amountDebited > 0
              ? amountDebited
              : Math.abs(numericAmount);

      const pairLabel =
        fromCurrency && toCurrency
          ? `${fromCurrency} → ${toCurrency}`
          : currency;

      const counterpartyText =
        direction === "in"
          ? pickFirstString(item, [
              "senderEmail",
              "senderAlias",
              "fromEmail",
              "counterparty",
            ])
          : pickFirstString(item, [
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

      const statusLabel = formatStatusLabel(pickFirstString(item, ["status"]));

      const conversionDebitHint =
        txType === "CONVERT" &&
        fromCurrency &&
        amountDebited &&
        amountDebited > 0
          ? `Desde ${formatCurrencyAmount(amountDebited, fromCurrency)}`
          : undefined;

      const subtitle =
        [statusLabel, conversionDebitHint].filter(Boolean).join(" · ") ||
        currency;

      const timestamp =
        (typeof item.createdAt === "string" && item.createdAt) ||
        (typeof item.date === "string" && item.date) ||
        "";

      const candidateDate = timestamp ? new Date(timestamp) : null;
      const parsedDate =
        candidateDate && !Number.isNaN(candidateDate.getTime())
          ? candidateDate
          : null;

      const id =
        (typeof item.id === "string" && item.id) ||
        (typeof item.id === "number" && String(item.id)) ||
        (typeof item.transactionId === "string" && item.transactionId) ||
        `tx-${index}`;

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
        parsedDate,
      };
    });
}

function ChevronDownIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`h-4 w-4 shrink-0 transition-transform ${
        isOpen ? "rotate-180" : ""
      }`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TransactionHistoryPage() {
  const { user } = useAuth();

  const [selectedType, setSelectedType] =
    useState<TransactionTypeFilter>("ALL");
  const [selectedCurrency, setSelectedCurrency] =
    useState<CurrencyFilter>("ALL");
  const [selectedDateRange, setSelectedDateRange] =
    useState<DateRangeFilter>("ALL");
  const [customDateFrom, setCustomDateFrom] = useState("");
  const [customDateTo, setCustomDateTo] = useState("");
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null);

  const [selectedTransaction, setSelectedTransaction] =
    useState<NormalizedTransaction | null>(null);
  const [copiedTxId, setCopiedTxId] = useState(false);

  const [offset, setOffset] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const filtersBarRef = useRef<HTMLDivElement>(null);

  const [transactions, setTransactions] = useState<NormalizedTransaction[]>([]);
  const [loadingOffset, setLoadingOffset] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);

  const isLoading = loadingOffset === offset;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        filtersBarRef.current &&
        !filtersBarRef.current.contains(event.target as Node)
      ) {
        setOpenDropdown(null);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setSelectedTransaction(null);
      }
    }

    if (openDropdown || selectedTransaction) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openDropdown, selectedTransaction]);

  const loadTransactions = useCallback(() => {
    setError(null);
    setLoadingOffset(offset);
    setRefreshTick((tick) => tick + 1);
  }, [offset]);

  useEffect(() => {
    let isActive = true;

    walletService
      .getTransactions({
        limit: PAGE_SIZE,
        offset,
      })
      .then((data) => {
        if (!isActive) return;
        const list = Array.isArray(data) ? data : [];
        setHasNextPage(list.length === PAGE_SIZE);
        setTransactions(normalizeTransactions(list, user?.email));
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (!isActive) return;
        setTransactions([]);
        setHasNextPage(false);
        setError(getTransactionsError(requestError));
      })
      .finally(() => {
        if (isActive) {
          setLoadingOffset((current) => (current === offset ? null : current));
        }
      });

    return () => {
      isActive = false;
    };
  }, [offset, refreshTick, user?.email]);

  const handleCopyTransactionId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedTxId(true);
      window.setTimeout(() => setCopiedTxId(false), 2000);
    } catch {
      // Ignora silenciosamente si el navegador bloquea el portapapeles
    }
  };

  const hasActiveFilters =
    selectedType !== "ALL" ||
    selectedCurrency !== "ALL" ||
    selectedDateRange !== "ALL" ||
    Boolean(customDateFrom) ||
    Boolean(customDateTo);

  function handleClearFilters() {
    setSelectedType("ALL");
    setSelectedCurrency("ALL");
    setSelectedDateRange("ALL");
    setCustomDateFrom("");
    setCustomDateTo("");
    setOpenDropdown(null);
  }

  const activeTypeLabel =
    selectedType === "ALL"
      ? "Tipo de transacción"
      : selectedType === "TRANSFER"
        ? "Transferencia"
        : (TYPE_FILTER_OPTIONS.find((opt) => opt.value === selectedType)
            ?.label ?? "Tipo de transacción");

  const activeCurrencyLabel =
    selectedCurrency === "ALL" ? "Moneda" : `Moneda: ${selectedCurrency}`;

  const activeDateLabel =
    selectedDateRange === "ALL"
      ? "Fecha"
      : selectedDateRange === "CUSTOM" && (customDateFrom || customDateTo)
        ? `${customDateFrom || "Inicio"} → ${customDateTo || "Hoy"}`
        : (DATE_FILTER_OPTIONS.find((opt) => opt.value === selectedDateRange)
            ?.label ?? "Fecha");

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );

    return transactions.filter((item) => {
      if (selectedType !== "ALL" && item.txType !== selectedType) {
        return false;
      }

      if (
        selectedCurrency !== "ALL" &&
        item.currency !== selectedCurrency &&
        item.fromCurrency !== selectedCurrency &&
        item.toCurrency !== selectedCurrency
      ) {
        return false;
      }

      if (selectedDateRange !== "ALL") {
        if (!item.parsedDate) return false;

        if (selectedDateRange === "7D") {
          const sevenDaysAgo = new Date(startOfToday);
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
          if (item.parsedDate < sevenDaysAgo) return false;
        } else if (selectedDateRange === "30D") {
          const thirtyDaysAgo = new Date(startOfToday);
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          if (item.parsedDate < thirtyDaysAgo) return false;
        } else if (selectedDateRange === "THIS_MONTH") {
          const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
          if (item.parsedDate < startOfMonth) return false;
        } else if (selectedDateRange === "CUSTOM") {
          if (customDateFrom) {
            const fromDate = new Date(`${customDateFrom}T00:00:00`);
            if (item.parsedDate < fromDate) return false;
          }
          if (customDateTo) {
            const toDate = new Date(`${customDateTo}T23:59:59`);
            if (item.parsedDate > toDate) return false;
          }
        }
      }

      return true;
    });
  }, [
    transactions,
    selectedType,
    selectedCurrency,
    selectedDateRange,
    customDateFrom,
    customDateTo,
  ]);

  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="mx-auto w-full max-w-110 space-y-5 lg:max-w-6xl lg:space-y-6">
      <section aria-labelledby="transactions-page-heading" className="lg:pt-1">
        <h1
          id="transactions-page-heading"
          className="font-display text-2xl font-bold tracking-tight text-auria-ink lg:text-[32px] lg:leading-tight"
        >
          Historial de transacciones
        </h1>
      </section>

      <div
        ref={filtersBarRef}
        aria-label="Filtros del historial"
        className="flex flex-nowrap items-center gap-2 sm:gap-2.5 lg:flex-wrap lg:gap-3"
      >
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() =>
              setOpenDropdown((prev) => (prev === "TYPE" ? null : "TYPE"))
            }
            aria-expanded={openDropdown === "TYPE"}
            aria-haspopup="listbox"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:gap-2 lg:px-4 lg:py-2.5 lg:text-sm ${
              selectedType !== "ALL"
                ? "bg-auria-forest text-white"
                : "border border-auria-border bg-auria-card text-auria-ink hover:bg-auria-cream"
            }`}
          >
            <span>{activeTypeLabel}</span>
            <ChevronDownIcon isOpen={openDropdown === "TYPE"} />
          </button>

          {openDropdown === "TYPE" && (
            <div
              role="listbox"
              aria-label="Opciones de tipo de transacción"
              className="absolute top-full left-0 z-30 mt-2 w-60 rounded-2xl border border-auria-border bg-auria-card p-1.5 shadow-lg"
            >
              {TYPE_FILTER_OPTIONS.map((option) => {
                const isSelected = selectedType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedType(option.value);
                      setOpenDropdown(null);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition lg:text-sm ${
                      isSelected
                        ? "bg-auria-lime-soft font-bold text-auria-forest"
                        : "font-medium text-auria-ink hover:bg-auria-page"
                    }`}
                  >
                    <span>{option.label}</span>
                    {isSelected && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() =>
              setOpenDropdown((prev) =>
                prev === "CURRENCY" ? null : "CURRENCY",
              )
            }
            aria-expanded={openDropdown === "CURRENCY"}
            aria-haspopup="listbox"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:gap-2 lg:px-4 lg:py-2.5 lg:text-sm ${
              selectedCurrency !== "ALL"
                ? "bg-auria-forest text-white"
                : "border border-auria-border bg-auria-card text-auria-ink hover:bg-auria-cream"
            }`}
          >
            <span>{activeCurrencyLabel}</span>
            <ChevronDownIcon isOpen={openDropdown === "CURRENCY"} />
          </button>

          {openDropdown === "CURRENCY" && (
            <div
              role="listbox"
              aria-label="Opciones de moneda"
              className="absolute top-full left-0 z-30 mt-2 w-48 rounded-2xl border border-auria-border bg-auria-card p-1.5 shadow-lg"
            >
              <button
                type="button"
                role="option"
                aria-selected={selectedCurrency === "ALL"}
                onClick={() => {
                  setSelectedCurrency("ALL");
                  setOpenDropdown(null);
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition lg:text-sm ${
                  selectedCurrency === "ALL"
                    ? "bg-auria-lime-soft font-bold text-auria-forest"
                    : "font-medium text-auria-ink hover:bg-auria-page"
                }`}
              >
                <span>Todas</span>
                {selectedCurrency === "ALL" && (
                  <span aria-hidden="true">✓</span>
                )}
              </button>

              {CURRENCY_CODES.map((currency) => {
                const isSelected = selectedCurrency === currency;
                return (
                  <button
                    key={currency}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedCurrency(currency);
                      setOpenDropdown(null);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs tabular-nums transition lg:text-sm ${
                      isSelected
                        ? "bg-auria-lime-soft font-bold text-auria-forest"
                        : "font-medium text-auria-ink hover:bg-auria-page"
                    }`}
                  >
                    <span>{currency}</span>
                    {isSelected && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() =>
              setOpenDropdown((prev) => (prev === "DATE" ? null : "DATE"))
            }
            aria-expanded={openDropdown === "DATE"}
            aria-haspopup="listbox"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:gap-2 lg:px-4 lg:py-2.5 lg:text-sm ${
              selectedDateRange !== "ALL"
                ? "bg-auria-forest text-white"
                : "border border-auria-border bg-auria-card text-auria-ink hover:bg-auria-cream"
            }`}
          >
            <span>{activeDateLabel}</span>
            <ChevronDownIcon isOpen={openDropdown === "DATE"} />
          </button>

          {openDropdown === "DATE" && (
            <div
              role="listbox"
              aria-label="Opciones de fecha"
              className="absolute top-full right-0 z-30 mt-2 w-68 rounded-2xl border border-auria-border bg-auria-card p-1.5 shadow-lg sm:right-auto sm:left-0"
            >
              {DATE_FILTER_OPTIONS.map((option) => {
                const isSelected = selectedDateRange === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedDateRange(option.value);
                      if (option.value !== "CUSTOM") {
                        setOpenDropdown(null);
                      }
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition lg:text-sm ${
                      isSelected
                        ? "bg-auria-lime-soft font-bold text-auria-forest"
                        : "font-medium text-auria-ink hover:bg-auria-page"
                    }`}
                  >
                    <span>{option.label}</span>
                    {isSelected && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}

              {selectedDateRange === "CUSTOM" && (
                <div className="mt-1.5 space-y-2 border-t border-auria-border px-2 pt-2.5 pb-1">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs font-medium text-auria-muted">
                      <span>Desde</span>
                      <input
                        type="date"
                        value={customDateFrom}
                        onChange={(event) =>
                          setCustomDateFrom(event.target.value)
                        }
                        className="w-full rounded-xl border border-auria-border bg-auria-page px-2.5 py-1.5 text-xs text-auria-ink focus:border-auria-forest focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-medium text-auria-muted">
                      <span>Hasta</span>
                      <input
                        type="date"
                        value={customDateTo}
                        onChange={(event) =>
                          setCustomDateTo(event.target.value)
                        }
                        className="w-full rounded-xl border border-auria-border bg-auria-page px-2.5 py-1.5 text-xs text-auria-ink focus:border-auria-forest focus:outline-none"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(null)}
                    className="w-full cursor-pointer rounded-xl bg-auria-forest py-2 text-xs font-semibold text-white transition hover:bg-auria-forest/90"
                  >
                    Aplicar fechas
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="shrink-0 cursor-pointer px-2 py-2 text-xs font-semibold whitespace-nowrap text-auria-forest transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:text-sm"
          >
            Limpiar
          </button>
        )}
      </div>

      <section aria-label="Listado completo de transacciones">
        {isLoading ? (
          <div
            className="space-y-3"
            role="status"
            aria-busy="true"
            aria-label="Cargando historial de transacciones"
          >
            {[0, 1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="h-16 animate-pulse rounded-xl bg-auria-card/70"
              />
            ))}
          </div>
        ) : error ? (
          <Card className="space-y-3 rounded-2xl border border-auria-border bg-auria-card p-5 shadow-xs lg:p-6">
            <div role="alert" aria-live="polite">
              <h2 className="text-base font-bold text-auria-ink lg:text-lg">
                No pudimos cargar el historial
              </h2>
              <p className="mt-1 text-sm text-auria-muted lg:text-base">
                {error}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 w-full rounded-xl text-sm font-semibold sm:w-auto sm:px-6"
              onClick={loadTransactions}
            >
              Reintentar
            </Button>
          </Card>
        ) : filteredTransactions.length === 0 ? (
          <div className="space-y-2 py-1">
            <p className="text-xs font-medium text-auria-muted lg:text-sm">
              Todavía no hay movimientos para mostrar
            </p>
            {hasActiveFilters && (
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-9 rounded-xl px-4 text-xs font-semibold"
                  onClick={handleClearFilters}
                >
                  Restablecer filtros
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <ul
              className="divide-y divide-auria-border/70 border-y border-auria-border/70"
              aria-label="Listado de transacciones"
            >
              {filteredTransactions.map((tx) => {
                const isIncoming = tx.direction === "in";

                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedTxId(false);
                        setSelectedTransaction(tx);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-1.5 py-3.5 text-left transition hover:bg-auria-card/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:gap-4 lg:px-2 lg:py-4"
                    >
                      <div className="flex min-w-0 items-center gap-3 lg:gap-4">
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-auria-lime/35 text-sm font-bold text-auria-forest lg:h-11 lg:w-11 lg:text-base"
                        >
                          {tx.txType === "CONVERT"
                            ? "⇄"
                            : isIncoming
                              ? "↓"
                              : "↑"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-auria-ink lg:text-base">
                            {tx.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-auria-muted">
                            {tx.subtitle}
                            {tx.timestamp
                              ? ` · ${formatTransactionDate(tx.timestamp)}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-bold whitespace-nowrap tabular-nums lg:text-base ${
                            isIncoming ? "text-auria-forest" : "text-auria-ink"
                          }`}
                        >
                          {tx.txType === "CONVERT"
                            ? ""
                            : isIncoming
                              ? "+"
                              : "-"}
                          {formatCurrencyAmount(tx.amount, tx.currency)}
                        </p>
                        <p className="text-xs font-medium text-auria-muted">
                          {tx.currency}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            {(offset > 0 || hasNextPage) && (
              <nav
                aria-label="Paginación del historial"
                className="flex items-center justify-between gap-3 pt-1"
              >
                <Button
                  type="button"
                  variant="secondary"
                  disabled={offset === 0 || isLoading}
                  onClick={() =>
                    setOffset((prev) => Math.max(0, prev - PAGE_SIZE))
                  }
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                >
                  ← Anterior
                </Button>

                <span className="text-sm font-semibold text-auria-muted tabular-nums">
                  Página {currentPage}
                </span>

                <Button
                  type="button"
                  variant="secondary"
                  disabled={!hasNextPage || isLoading}
                  onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                >
                  Siguiente →
                </Button>
              </nav>
            )}
          </div>
        )}
      </section>

      {selectedTransaction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transaction-summary-title"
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
                <h2
                  id="transaction-summary-title"
                  className="font-display mt-2 text-xl font-bold text-auria-ink"
                >
                  Resumen del movimiento
                </h2>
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

              {selectedTransaction.timestamp && (
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-auria-muted">Fecha y hora</dt>
                  <dd className="font-semibold text-auria-ink">
                    {formatTransactionDate(selectedTransaction.timestamp)}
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
    </div>
  );
}
