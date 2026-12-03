import { Link } from "react-router";

interface QuickActionItem {
  label: string;
  extendedLabel: string;
  to: string;
  icon: "add" | "send" | "convert";
}

interface WalletQuickActionsProps {
  embeddedInHero?: boolean;
  extendedLabels?: boolean;
  variant?: "default" | "light" | "pill";
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    label: "Añadir",
    extendedLabel: "Añadir dinero",
    to: "/operations/add",
    icon: "add",
  },
  {
    label: "Enviar",
    extendedLabel: "Enviar dinero",
    to: "/operations/send",
    icon: "send",
  },
  {
    label: "Convertir",
    extendedLabel: "Convertir moneda",
    to: "/operations/convert",
    icon: "convert",
  },
];

function ActionIcon({
  icon,
  isLight,
}: {
  icon: QuickActionItem["icon"];
  isLight: boolean;
}) {
  const colorClass = isLight ? "text-auria-forest" : "";

  if (icon === "add") {
    return (
      <svg
        className={`h-4 w-4 shrink-0 lg:h-5 lg:w-5 ${colorClass}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v8M8 12h8" strokeLinecap="round" />
      </svg>
    );
  }

  if (icon === "send") {
    return (
      <svg
        className={`h-4 w-4 shrink-0 lg:h-5 lg:w-5 ${colorClass}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12h8" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      className={`h-4 w-4 shrink-0 lg:h-5 lg:w-5 ${colorClass}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        d="M7 8h10m0 0-3-3m3 3-3 3M17 16H7m0 0 3-3m-3 3 3 3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WalletQuickActions({
  embeddedInHero = false,
  extendedLabels = false,
  variant = "default",
}: WalletQuickActionsProps) {
  const isLight = variant === "light";
  const isPill = variant === "pill";

  if (isPill) {
    return (
      <nav aria-label="Acciones rápidas">
        <ul className="flex w-full items-center rounded-2xl border border-auria-border bg-auria-card py-4 shadow-2xs">
          {QUICK_ACTIONS.map((action, index) => (
            <li key={action.label} className="flex min-w-0 flex-1 items-center">
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className="h-9 w-px shrink-0 bg-auria-border"
                />
              )}
              <Link
                to={action.to}
                className="flex w-full flex-col items-center justify-center gap-2 px-3 py-1 text-center text-auria-ink no-underline transition hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
              >
                <ActionIcon icon={action.icon} isLight />
                <span className="text-sm font-semibold tracking-tight text-auria-ink">
                  {extendedLabels ? action.extendedLabel : action.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Acciones rápidas">
      <ul
        className={`grid grid-cols-3 gap-2.5 ${
          embeddedInHero
            ? "lg:flex lg:max-w-[calc(100%-10.5rem)] lg:items-center lg:justify-start lg:gap-2.5"
            : "lg:gap-4"
        }`}
      >
        {QUICK_ACTIONS.map((action) => (
          <li
            key={action.label}
            className={`min-w-0 ${embeddedInHero ? "lg:flex-1" : ""}`}
          >
            <Link
              to={action.to}
              className={`flex min-h-19 w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-center no-underline transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
                embeddedInHero
                  ? "bg-auria-forest text-white shadow-xs hover:bg-auria-forest/90 focus-visible:outline-auria-lime lg:min-h-9 lg:w-full lg:flex-row lg:gap-1.5 lg:rounded-full lg:border lg:border-auria-lime/35 lg:bg-white/10 lg:px-4 lg:py-1.5 lg:text-white lg:shadow-none lg:hover:border-auria-lime lg:hover:bg-auria-lime lg:hover:text-auria-forest"
                  : isLight
                    ? "border border-auria-border bg-white text-auria-ink shadow-xs hover:border-auria-forest/40 hover:bg-auria-lime-soft/30 focus-visible:outline-auria-forest lg:min-h-12 lg:flex-row lg:gap-2.5 lg:py-3.5"
                    : "bg-auria-forest text-white shadow-sm hover:bg-auria-forest/90 focus-visible:outline-auria-forest lg:min-h-11 lg:flex-row lg:gap-2 lg:py-2.5"
              }`}
            >
              <ActionIcon icon={action.icon} isLight={isLight} />
              <span className="text-xs font-semibold tracking-tight lg:text-base lg:font-bold">
                {extendedLabels ? (
                  <>
                    <span className="lg:hidden">{action.label}</span>
                    <span className="hidden lg:inline">
                      {action.extendedLabel}
                    </span>
                  </>
                ) : (
                  action.label
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
