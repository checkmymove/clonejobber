import { ClickableRow } from "@/components/clickable-row";
import Link from "next/link";
import { formatDateLondon } from "@/lib/format";
import { listClients } from "@/lib/clients/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const rows = await listClients("moving-london", q);

  return (
    <div>
      <PageHeader
        title="Clients"
        subtitle={`${rows.length} client(s) · search by name, email or phone`}
        action={
          <Link
            href="/clientes/novo"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white hover:opacity-90"
          >
            + New client
          </Link>
        }
      />

      <Card className="p-4">
        <form method="get" className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search by name, email or phone"
            aria-label="Search clients"
            className="h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none focus:border-accent"
          />
          <button
            type="submit"
            className="h-10 shrink-0 rounded-xl bg-ink px-4 text-sm font-bold text-white hover:opacity-90"
          >
            Search
          </button>
        </form>

        {rows.length === 0 ? (
          <div className="mt-3">
            <EmptyState>
              {q
                ? `No clients match “${q}”.`
                : "No clients yet — share the public form or add one manually."}
            </EmptyState>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full fit-table text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-mute">
                  <th className="py-2 pr-3 font-bold">Client</th>
                  <th className="py-2 pr-3 font-bold">Email</th>
                  <th className="py-2 pr-3 font-bold">Phone</th>
                  <th className="py-2 text-right font-bold">Since</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <ClickableRow key={c.id} href={`/clientes/${c.id}`}>
                    <td className="py-3 pr-3">
                      <Link
                        href={`/clientes/${c.id}`}
                        className="font-bold text-ink hover:underline"
                      >
                        {c.first_name} {c.last_name}
                      </Link>
                      {c.company_name ? (
                        <p className="text-xs text-ink-mute">
                          {c.company_name}
                        </p>
                      ) : null}
                    </td>
                    <td
                      data-label="Email"
                      className="py-3 pr-3 text-[13px] text-ink-soft"
                    >
                      {c.email}
                    </td>
                    <td
                      data-label="Phone"
                      className="whitespace-nowrap py-3 pr-3 text-[13px] text-ink-soft"
                    >
                      {c.phone}
                    </td>
                    <td
                      data-label="Since"
                      className="py-3 text-right text-[13px] text-ink-soft"
                    >
                      {formatDateLondon(c.created_at)}
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
