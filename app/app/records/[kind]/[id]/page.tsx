import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone } from "lucide-react";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { quoteListStatus } from "@/lib/quotes/metrics";
import { getQuoteDetail } from "@/lib/quotes/queries";
import { REQUEST_STATUS_META, requestListStatus } from "@/lib/requests/metrics";
import { getRequestDetail } from "@/lib/requests/queries";

export const dynamic = "force-dynamic";

type Card = {
  title: string;
  client: string;
  clientId: string;
  phone: string;
  status: string;
  date: string;
  collection: string;
  delivery: string;
  inventory: string;
  lines: { name: string; description: string; quantity: number; total: number }[];
  total: number | null;
  desktop: string;
};

const place = (...parts: (string | null | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(", ");

async function load(kind: string, id: string): Promise<Card | null> {
  if (kind === "request") {
    const r = await getRequestDetail(id);
    return r && {
      title: `Request ${r.number}`, client: r.client_name, clientId: r.client_id, phone: r.client_phone,
      status: REQUEST_STATUS_META[requestListStatus(r)].label,
      date: r.move_date ? `Move on ${formatDateNumericLondon(r.move_date)}` : "No move date",
      collection: place(r.pickup_address, r.pickup_postcode), delivery: place(r.delivery_address, r.delivery_postcode),
      inventory: r.inventory_description, lines: [], total: null, desktop: `/solicitacoes/${id}`,
    };
  }
  const q = await getQuoteDetail(id);
  return q && {
    title: `Quote ${q.number}`, client: q.client_name, clientId: q.client_id, phone: q.client_phone,
    status: quoteListStatus(q.status, q.job_id ? q.created_at : null, q.archived_at).label,
    date: `Created ${formatDateNumericLondon(q.created_at)}`,
    collection: q.collection?.address ?? "", delivery: q.delivery?.address ?? "",
    inventory: q.inventory, lines: q.lines, total: q.total, desktop: `/cotacoes/${id}`,
  };
}

export default async function AppRecord({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const member = await requireManager();
  const { kind, id } = await params;
  if ((kind !== "request" && kind !== "quote") || !(await ownsRecord(member, kind, id))) notFound();
  const card = await load(kind, id);
  if (!card) notFound();
  return (
    <>
      <PageTitle title={card.title} subtitle={card.client} back={`/app/search?kind=${kind}s`} />
      <div className="space-y-3">
        <p className="flex items-center justify-between rounded-2xl border border-line bg-card p-4 text-sm font-bold text-ink">
          <span>{card.status}</span>
          <span className="text-ink-soft">{card.date}</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {card.phone ? <a href={`tel:${card.phone.replace(/[^+\d]/g, "")}`} className={primaryButton}><Phone size={18} aria-hidden /> Call</a> : null}
          <Link href={`/app/clients/${card.clientId}`} className={outlineButton}>Open client</Link>
        </div>
        <Box title="Collection address"><p className="text-sm text-ink">{card.collection || "—"}</p></Box>
        <Box title="Delivery address"><p className="text-sm text-ink">{card.delivery || "—"}</p></Box>
        {card.lines.length ? (
          <Box title="Products & services">
            <ul className="space-y-2">
              {card.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm text-ink">
                  <span className="min-w-0"><span className="font-bold">{l.name}</span> × {l.quantity}</span>
                  <span className="font-semibold">{formatGBP(l.total)}</span>
                </li>
              ))}
            </ul>
            {card.total === null ? null : <p className="mt-3 flex justify-between border-t border-line pt-2 text-sm font-extrabold text-ink"><span>Total</span><span>{formatGBP(card.total)}</span></p>}
          </Box>
        ) : null}
        <Box title="Inventory list"><p className="whitespace-pre-wrap text-sm text-ink">{card.inventory?.trim() || "—"}</p></Box>
        {member.desktop ? <Link href={card.desktop} className={outlineButton}>Open on the desktop dashboard</Link> : null}
      </div>
    </>
  );
}
