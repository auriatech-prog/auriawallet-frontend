import { CURRENCY_CONFIG, formatCurrencyAmount } from "@/config/currencies";
import type { CurrencyCode } from "@/types/wallet";

interface BalanceCardProps {
  currency: CurrencyCode;
  amount: string | null;
  isVisible: boolean;
  isSelected?: boolean;
  onSelect?: () => void;
}

function CurrencyFlag({ currency }: { currency: CurrencyCode }) {
  if (currency === "ARS") {
    return (
      <svg
        className="h-9 w-9 shrink-0 rounded-full border border-auria-border lg:h-8 lg:w-8 lg:border-white/25"
        viewBox="0 0 36 36"
        aria-hidden="true"
      >
        <rect width="36" height="12" y="0" fill="#74ACDF" />
        <rect width="36" height="12" y="12" fill="#FFFFFF" />
        <rect width="36" height="12" y="24" fill="#74ACDF" />
        <circle cx="18" cy="18" r="3.2" fill="#F6B40E" />
      </svg>
    );
  }

  if (currency === "USD") {
    return (
      <svg
        className="h-9 w-9 shrink-0 rounded-full border border-auria-border lg:h-8 lg:w-8 lg:border-white/25"
        viewBox="0 0 36 36"
        aria-hidden="true"
      >
        <rect width="36" height="36" fill="#FFFFFF" />
        <rect width="36" height="4" y="0" fill="#B22234" />
        <rect width="36" height="4" y="8" fill="#B22234" />
        <rect width="36" height="4" y="16" fill="#B22234" />
        <rect width="36" height="4" y="24" fill="#B22234" />
        <rect width="36" height="4" y="32" fill="#B22234" />
        <rect width="18" height="19" x="0" y="0" fill="#3C3B6E" />
      </svg>
    );
  }

  return (
    <svg
      className="h-9 w-9 shrink-0 rounded-full border border-auria-border lg:h-8 lg:w-8 lg:border-white/25"
      viewBox="0 0 36 36"
      aria-hidden="true"
    >
      <rect width="36" height="36" fill="#003399" />
      <circle
        cx="18"
        cy="18"
        r="9"
        fill="none"
        stroke="#FFCC00"
        strokeWidth="2.2"
        strokeDasharray="1.8 2.9"
      />
    </svg>
  );
}

export function BalanceCard({
  currency,
  amount,
  isVisible,
  isSelected = false,
  onSelect,
}: BalanceCardProps) {
  const currencyConfig = CURRENCY_CONFIG[currency];

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`relative flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 text-left shadow-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest lg:h-full lg:min-h-40 lg:flex-col lg:items-stretch lg:justify-between lg:rounded-3xl lg:border-white/10 lg:bg-[#1B4D35] lg:p-6 lg:text-white lg:shadow-sm lg:ring-0 lg:hover:bg-[#21593E] ${
        isSelected
          ? "border-auria-forest/45 bg-auria-lime-soft/20 ring-1 ring-auria-forest/20"
          : "border-auria-border bg-auria-card hover:border-auria-forest/30"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -bottom-12 hidden h-28 w-40 rounded-full bg-auria-lime/15 blur-xs lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 -bottom-14 hidden h-24 w-32 rounded-full bg-auria-lime/40 lg:block"
      />

      <div className="relative z-10 flex min-w-0 items-center gap-3.5 lg:w-full lg:gap-3">
        <CurrencyFlag currency={currency} />
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-wide text-auria-ink lg:text-base lg:text-white">
            {currency}
          </p>
          <p className="truncate text-xs text-auria-muted lg:text-white/75">
            {currencyConfig.label}
          </p>
        </div>
      </div>

      <div className="relative z-10 flex min-w-0 shrink-0 items-center gap-2 lg:mt-4 lg:w-full lg:flex-col lg:items-start lg:gap-1">
        <p className="hidden text-sm text-white/80 lg:block">
          Saldo disponible
        </p>
        <p className="text-sm font-semibold tracking-tight whitespace-nowrap text-auria-ink tabular-nums sm:text-base lg:w-full lg:truncate lg:text-3xl lg:font-bold lg:text-white">
          {amount === null
            ? "—"
            : isVisible
              ? formatCurrencyAmount(amount, currency)
              : "••••••"}
        </p>
        <svg
          className="h-4 w-4 shrink-0 text-auria-muted lg:hidden"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </button>
  );
}
