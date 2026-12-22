import { notFound } from "next/navigation";
import { NewRequestForm } from "@/components/app/new-request-form";
import { PageTitle } from "@/components/app/ui";
import { clientChoices } from "@/lib/app/forms";
import { ownsRecord } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getActiveServices } from "@/lib/requests/company";
import { requestSnapshotFromDetail } from "@/lib/requests/edit-snapshot";
import { getRequestDetail } from "@/lib/requests/queries";

export const dynamic = "force-dynamic";

export default async function EditRequest({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  if (!(await ownsRecord(member, "request", id))) notFound();
  const [r, clients, services] = await Promise.all([getRequestDetail(id), clientChoices(member), getActiveServices(member.companyId)]);
  if (!r) notFound();
  return (
    <>
      <PageTitle title={`Edit request ${r.number}`} subtitle={r.client_name} back={`/app/records/request/${id}`} />
      <NewRequestForm
        clients={clients}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
        initialClient={clients.find((c) => c.id === r.client_id) ?? null}
        saved={requestSnapshotFromDetail(r)}
      />
    </>
  );
}
