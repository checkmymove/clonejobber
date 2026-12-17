import Link from "next/link";
import type { ReactNode } from "react";
import { Landmark } from "lucide-react";
import { cn } from "@/lib/cn";

const TABS = [
  { key: "payments", label: "Payments", href: "/pagamentos" },
  { key: "expenses", label: "Expenses", href: "/despesas" },
] as const;

/** Finance: title, Payment methods, the tab's main action, then the Payments | Expenses tabs. */
export function FinanceHeader({ tab, action }: { tab: "payments" | "expenses" | "methods"; action?: ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Finance</h1>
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
      <nav aria-label="Finance" className="flex gap-6 border-b border-line">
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
    </div>
  );
}
