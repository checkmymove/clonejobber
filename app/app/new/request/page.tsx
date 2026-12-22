import { NewRequestForm } from "@/components/app/new-request-form";
import { PageTitle } from "@/components/app/ui";
import { requireManager } from "@/lib/auth/member";
import { listClientsForSelect } from "@/lib/clients/queries";
import { getActiveServices } from "@/lib/requests/company";

export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  const member = await requireManager();
  const [clients, services] = await Promise.all([listClientsForSelect(member.companySlug), getActiveServices(member.companyId)]);
  return (
    <>
      <PageTitle title="New request" back="/app" />
      <NewRequestForm
        clients={clients.map((c) => ({
          id: c.id, name: `${c.first_name} ${c.last_name}`.trim() || c.email, phone: c.phone,
          address: c.address_line ?? "", postcode: c.postcode ?? "",
        }))}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
      />
    </>
  );
}
