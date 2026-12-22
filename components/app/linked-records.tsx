import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Box } from "@/components/app/ui";
import { formatDateNumericLondon } from "@/lib/format";
import { getFunnelHistory, type FunnelStage } from "@/lib/funnel/history";

export const RECORD_PATH: Record<FunnelStage, string> = {
  client: "/app/clients",
  request: "/app/records/request",
  quote: "/app/records/quote",
  job: "/app/jobs",
  invoice: "/app/invoices",
  payment: "/app/payments",
};
const LABEL: Record<FunnelStage, string> = { client: "Client", request: "Request", quote: "Quote", job: "Job", invoice: "Invoice", payment: "Payment" };

/** The document's whole chain, client to payment, as in the desktop's history card. */
export async function LinkedRecords({ current, ...anchor }: Parameters<typeof getFunnelHistory>[0] & { current: string }) {
  const steps = await getFunnelHistory(anchor);
  return (
    <Box title="Linked records">
      <ul className="divide-y divide-line">
        {steps.map((s) => {
          const here = s.id === current;
          const row = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{LABEL[s.stage]} {s.stage === "client" ? s.detail : s.number}</span>
                <span className="block text-xs text-ink-soft">{formatDateNumericLondon(s.at)}{here ? " · This one" : ""}</span>
              </span>
              {here ? null : <ChevronRight size={16} className="text-ink-mute" aria-hidden />}
            </>
          );
          const className = "flex min-h-12 items-center gap-2 py-2";
          return (
            <li key={`${s.stage}-${s.id}`}>
              {here ? <div className={className}>{row}</div> : <Link href={`${RECORD_PATH[s.stage]}/${s.id}`} className={className}>{row}</Link>}
            </li>
          );
        })}
      </ul>
    </Box>
  );
}
