import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { outlineButton } from "@/components/app/styles";
import { SearchBox } from "@/components/app/search-box";
import { SEARCH_KINDS, SEARCH_PAGE, searchApp, type SearchHit } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { clients: "Client", requests: "Request", quotes: "Quote", jobs: "Job", invoices: "Invoice", payments: "Payment", expenses: "Expense" };

export default async function AppSearch({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; status?: string; show?: string }> }) {
  const member = await requireManager();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const kind = SEARCH_KINDS.find((k) => k.key === params.kind)?.key ?? null;
  const status = kind && params.status ? params.status.slice(0, 40) : null;
  const show = Math.min(1000, Math.max(SEARCH_PAGE, Number(params.show) || SEARCH_PAGE));
  const { hits, total, all, statuses } = await searchApp(member, q, kind, status, show);
  const href = (key: string | null, state: string | null = null, more = 0) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (key) query.set("kind", key);
    if (state) query.set("status", state);
    if (more) query.set("show", String(more));
    return `/app/search?${query}`;
  };
  const chip = (current: boolean) =>
    `flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-bold ${current ? "border-ink bg-ink text-white" : "border-line bg-card text-ink"}`;

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Search</h1>
      <SearchBox q={q} kind={kind} />
      <nav aria-label="Filter" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <Link replace href={href(null)} aria-current={kind ? undefined : "true"} className={chip(!kind)}>All</Link>
        {SEARCH_KINDS.map((k) => (
          <Link replace key={k.key} href={href(k.key)} aria-current={kind === k.key ? "true" : undefined} className={chip(kind === k.key)}>{k.label}</Link>
        ))}
      </nav>
      {statuses.length ? (
        <nav aria-label="Status" className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <Link replace href={href(kind)} aria-current={status ? undefined : "true"} className={chip(!status)}>Any status ({all})</Link>
          {statuses.map((x) => (
            <Link replace key={x.key} href={href(kind, x.key)} aria-current={status === x.key ? "true" : undefined} className={chip(status === x.key)}>{x.label} ({x.n})</Link>
          ))}
        </nav>
      ) : null}
      <h2 className="mt-4 text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">{q ? "Results" : "Recently active"}</h2>
      {hits.length === 0 ? <p className="mt-2 rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">Nothing found.</p> : null}
      <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card empty:hidden">
        {hits.map((h) => <Hit key={`${h.kind}-${h.id}`} hit={h} />)}
      </ul>
      {total > hits.length ? (
        <Link replace scroll={false} href={href(kind, status, show + SEARCH_PAGE)} className={`${outlineButton} mt-3`}>Show more ({total - hits.length})</Link>
      ) : null}
    </>
  );
}

function Hit({ hit }: { hit: SearchHit }) {
  const target = hit.href ?? hit.desktopHref;
  const phone = hit.phone.replace(/[^+\d]/g, "");
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex justify-between gap-3">
          <span className="truncate text-[15px] font-bold text-ink">{hit.title}</span>
          {hit.amount === null ? null : <span className="shrink-0 text-sm font-bold text-ink">{formatGBP(hit.amount)}</span>}
        </span>
        <span className="block truncate text-sm text-ink-soft">{hit.detail}</span>
        <span className="block text-xs text-ink-soft">
          {[LABEL[hit.kind], hit.status, formatDateNumericLondon(hit.at)].filter(Boolean).join(" · ")}
        </span>
      </span>
      {target ? <ChevronRight size={16} className="shrink-0 text-ink-mute" aria-hidden /> : null}
    </>
  );
  const row = "flex min-w-0 flex-1 items-center gap-2 p-3";
  return (
    <li className="flex items-center hover:bg-[#f7f8f8]">
      {target ? <Link href={target} className={row}>{body}</Link> : <div className={row}>{body}</div>}
      {hit.kind === "clients" && phone ? (
        <a href={`tel:${phone}`} aria-label={`Call ${hit.title}`} className="mr-3 grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-white">
          <Phone size={18} />
        </a>
      ) : null}
    </li>
  );
}
