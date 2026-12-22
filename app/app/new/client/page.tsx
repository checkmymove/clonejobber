import { NewClientForm } from "@/components/app/new-client-form";
import { PageTitle } from "@/components/app/ui";
import { requireManager } from "@/lib/auth/member";

export const dynamic = "force-dynamic";

export default async function NewClientPage() {
  await requireManager();
  return (
    <>
      <PageTitle title="New client" back="/app" />
      <NewClientForm />
    </>
  );
}
