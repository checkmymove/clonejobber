import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, FileText, Inbox, Mail, Pencil, Phone, ReceiptText } from "lucide-react";
import { DirectionsLink } from "@/components/app/directions-link";
import { EditProperty } from "@/components/app/property-sheet";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { WorkList } from "@/components/app/work-list";
import { locate } from "@/lib/geo/geocode";
import { getClientWork } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getCrmClient, getProperties } from "@/lib/clients/crm-queries";

export const dynamic = "force-dynamic";

const CREATE = [
  { kind: "request", label: "Request", icon: Inbox },
  { kind: "quote", label: "Quote", icon: FileText },
  { kind: "job", label: "Job", icon: Briefcase },
  { kind: "invoice", label: "Invoice", icon: ReceiptText },
] as const;

export default async function AppClient({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  const work = await getClientWork(member, id);
  if (!work) notFound();
  const [client, properties] = await Promise.all([getCrmClient(id), getProperties(id)]);
  if (!client) notFound();
  const full = (p: (typeof properties)[number]) => [p.address_line, p.street_2, p.city, p.postcode].map((v) => v?.trim()).filter((v) => v && v !== "—").join(", ");
  const places = await locate(properties.map(full));
  const name = [/^(no title|none)?$/i.test(client.title.trim()) ? "" : client.title, client.first_name, client.last_name].filter(Boolean).join(" ");
  const phone = client.phone_mobile || client.phone;
  return (
    <>
      <PageTitle title={name || client.company_name || "Client"} subtitle={client.company_name ?? undefined} back="/app/search?kind=clients" />
      <div className="grid grid-cols-2 gap-2">
        {phone ? <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className={primaryButton}><Phone size={18} aria-hidden /> Call</a> : null}
        {client.email ? <a href={`mailto:${client.email}`} className={outlineButton}><Mail size={18} aria-hidden /> Email</a> : null}
      </div>
      <div className="mt-3 space-y-3">
        <Box title="Create">
          <div className="grid grid-cols-2 gap-2">
            {CREATE.map(({ kind, label, icon: Icon }) => (
              <Link key={kind} href={`/app/new/${kind}?clientId=${id}`} className={outlineButton}><Icon size={16} aria-hidden /> {label}</Link>
            ))}
          </div>
        </Box>
        <Box
          title="Contact"
          action={
            <Link href={`/app/clients/${id}/edit`} aria-label="Edit client" className="grid h-10 w-10 place-items-center rounded-xl text-accent"><Pencil size={17} /></Link>
          }
        >
          <p className="text-sm text-ink">{phone || "No phone"}</p>
          <p className="break-words text-sm text-ink">{client.email || "No email"}</p>
        </Box>
        <Box title="Properties">
          {properties.length ? (
            <div className="space-y-4">
              {properties.map((p) => {
                const address = full(p);
                return (
                  <div key={p.id} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{address || "No address"}{p.is_primary && properties.length > 1 ? " · Main" : ""}</p>
                      {p.instructions ? <p className="whitespace-pre-wrap text-sm text-ink-soft">{p.instructions}</p> : null}
                      {address ? <div className="mt-3 flex flex-wrap"><DirectionsLink address={address} place={places.get(address) ?? null} /></div> : null}
                    </div>
                    <EditProperty clientId={id} property={p} />
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className={properties.length ? "mt-3" : ""}><EditProperty clientId={id} /></div>
        </Box>
        <WorkList items={work} />
      </div>
    </>
  );
}
