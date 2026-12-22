import { Box, PageTitle } from "@/components/app/ui";
import { requireManager } from "@/lib/auth/member";
import { COMPANY_PHONE_DISPLAY } from "@/lib/email/templates";

export const dynamic = "force-dynamic";

export default async function AppCompany() {
  const member = await requireManager();
  return (
    <>
      <PageTitle title="Company details" back="/app/more" />
      <Box title="Company">
        <p className="text-[15px] font-bold text-ink">{member.companyName}</p>
        <a href={`tel:${COMPANY_PHONE_DISPLAY.replace(/[^+\d]/g, "")}`} className="text-sm font-semibold text-accent underline">{COMPANY_PHONE_DISPLAY}</a>
        <p className="mt-2 text-sm text-ink-soft">Times are London time and amounts are in pounds (£).</p>
      </Box>
    </>
  );
}
