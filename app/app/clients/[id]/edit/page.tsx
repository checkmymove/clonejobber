import { notFound } from "next/navigation";
import { EditClientForm } from "@/components/app/edit-client-form";
import { PageTitle } from "@/components/app/ui";
import { getClientWork } from "@/lib/app/office";
import { requireManager } from "@/lib/auth/member";
import { getCrmClient } from "@/lib/clients/crm-queries";

export const dynamic = "force-dynamic";

export default async function EditClient({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireManager();
  const { id } = await params;
  // Null when the client is not this company's.
  if (!(await getClientWork(member, id))) notFound();
  const client = await getCrmClient(id);
  if (!client) notFound();
  return (
    <>
      <PageTitle title="Edit client" subtitle={`${client.first_name} ${client.last_name}`.trim()} back={`/app/clients/${id}`} />
      <EditClientForm client={client} />
    </>
  );
}
