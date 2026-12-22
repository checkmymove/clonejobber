import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Box } from "@/components/app/ui";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import type { ClientWork } from "@/lib/app/office";

export function WorkList({ items }: { items: ClientWork[] }) {
  return (
    <Box title="Work">
      {items.length === 0 ? <p className="text-sm text-ink-soft">No work yet.</p> : null}
      <ul className="divide-y divide-line">
        {items.map((w) => {
          const row = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{w.label}</span>
                <span className="block text-xs text-ink-soft">{formatDateNumericLondon(w.at)}</span>
              </span>
              {w.amount === null ? null : <span className="text-sm font-bold text-ink">{formatGBP(w.amount)}</span>}
              {w.href ? <ChevronRight size={16} className="text-ink-mute" aria-hidden /> : null}
            </>
          );
          const className = "flex min-h-12 items-center gap-2 py-2";
          return <li key={w.key}>{w.href ? <Link href={w.href} className={className}>{row}</Link> : <div className={className}>{row}</div>}</li>;
        })}
      </ul>
    </Box>
  );
}
