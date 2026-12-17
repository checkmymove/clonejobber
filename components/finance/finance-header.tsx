import Link from "next/link";
import type { ReactNode } from "react";
import { Landmark } from "lucide-react";
import { ShellHeaderBar } from "@/components/layout/shell-header";
import { cn } from "@/lib/cn";

const TABS = [
  { key: "payments", label: "Payments", href: "/pagamentos" },
  { key: "expenses", label: "Expenses", href: "/despesas" },
] as const;

/**
 * Finance: title, Payment methods, the tab's main action, then the Payments | Expenses tabs.
 * It sits in the top bar under the search, so it stays in place while the page scrolls.
 */
export function FinanceHeader({ tab, action }: { tab: "payments" | "expenses" | "methods"; action?: ReactNode }) {
  return (
    <ShellHeaderBar>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold leading-tight tracking-tight text-ink">Finance</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/pagamentos/metodos"
            aria-current={tab === "methods" ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink hover:bg-cream",
              tab === "methods" && "border-ink",
            )}
          >
            <Landmark size={16} aria-hidden />
            Payment methods
          </Link>
          {action}
        </div>
      </div>
      {/* The bar's bottom border is the tabs' baseline: -mb-3 cancels its padding. */}
      <nav aria-label="Finance" className="-mb-3 flex gap-6">
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-1 pb-2.5 text-sm font-bold",
                active ? "border-accent text-ink" : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </ShellHeaderBar>
  );
}
