import { notFound } from "next/navigation";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { CustomFieldsManager } from "@/components/settings/custom-fields-manager";
import { listPropertyCustomFieldsForSettings } from "@/lib/properties/queries";

export const dynamic = "force-dynamic";

export default async function CustomFieldsSettingsPage() {
  const companyId = await getCompanyId(COMPANY_SLUG);
  if (!companyId) notFound();
  const fields = await listPropertyCustomFieldsForSettings(companyId);
  return (
    <div>
      <SettingsTabs active="/configuracoes/custom-fields" />
      <PageHeader
        title="Custom fields"
        subtitle="Track additional information specific to your business with custom fields."
      />
      <CustomFieldsManager initial={fields} />
    </div>
  );
}
