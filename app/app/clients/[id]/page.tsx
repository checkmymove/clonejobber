import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { DirectionsLink } from "@/components/app/directions-link";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { Box, PageTitle } from "@/components/app/ui";
import { WorkList } from "@/components/app/work-list";
import { getClientWork } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getCrmClient, getProperties } from "@/lib/clients/crm-queries";

export const dynamic = "force-dynamic";

export default async function AppClient({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  const work = await getClientWork(member, id);
  if (!work) notFound();
  const [client, properties] = await Promise.all([getCrmClient(id), getProperties(id)]);
  if (!client) notFound();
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
        <Box title="Contact">
          <p className="text-sm text-ink">{phone || "No phone"}</p>
          <p className="break-words text-sm text-ink">{client.email || "No email"}</p>
        </Box>
        {properties.length ? (
          <Box title="Properties">
            <div className="space-y-4">
              {properties.map((p) => {
                const address = [p.address_line, p.street_2, p.city, p.postcode].map((v) => v?.trim()).filter((v) => v && v !== "—").join(", ");
                return address ? (
                  <div key={p.id}>
                    <p className="text-sm font-semibold text-ink">{address}</p>
                    <DirectionsLink address={address} />
                  </div>
                ) : null;
              })}
            </div>
          </Box>
        ) : null}
        <WorkList items={work} />
      </div>
    </>
  );
}
