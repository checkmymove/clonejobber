import { getMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { buildInvoicePdf, pdfDownload } from "@/lib/pdf/builders";

export const dynamic = "force-dynamic";

/** The invoice PDF for managers signed in to the app. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await getMember();
  const { id } = await params;
  if (member?.role !== "admin" || !isUuid(id)) return new Response("Not found", { status: 404 });
  const [own] = await sql`select 1 from invoices where id = ${id} and company_id = ${member.companyId}`;
  const pdf = own ? await buildInvoicePdf(id) : null;
  return pdf ? pdfDownload(pdf, "inline") : new Response("Not found", { status: 404 });
}
