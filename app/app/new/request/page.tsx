import { NewRequestForm } from "@/components/app/new-request-form";
import { PageTitle } from "@/components/app/ui";
import { clientChoices } from "@/lib/app/forms";
import { requireManager } from "@/lib/auth/member";
import { getActiveServices } from "@/lib/requests/company";

export const dynamic = "force-dynamic";

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  const member = await requireManager();
  const { clientId } = await searchParams;
  const [clients, services] = await Promise.all([clientChoices(member), getActiveServices(member.companyId)]);
  return (
    <>
      <PageTitle title="New request" back={clientId ? `/app/clients/${clientId}` : "/app"} />
      <NewRequestForm
        clients={clients}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
        initialClient={clients.find((c) => c.id === clientId) ?? null}
      />
    </>
  );
}
