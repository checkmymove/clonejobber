import { requireAdmin } from "@/lib/auth/session";
import { getCompanyId } from "@/lib/company";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";

// Serves a file attached in the send dialog to the signed-in administrator only.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const companyId = await getCompanyId();
  const rows = await sql<{ mime_type: string; data: Buffer; file_name: string }[]>`
    select mime_type, data, file_name from send_attachments
    where id = ${id} and company_id = ${companyId} and octet_length(data) = file_size
    limit 1
  `;
  const file = rows[0];
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.data as unknown as BodyInit, {
    headers: {
      "content-type": file.mime_type,
      "content-disposition": `inline; filename="${encodeURIComponent(file.file_name)}"`,
      "cache-control": "private, max-age=3600",
    },
  });
}
