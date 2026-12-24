import { canOpenJob, fieldTablesReady } from "@/lib/app/access";
import { loadPhoto } from "@/lib/app/photos";
import { getMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { isUuid } from "@/lib/funnel/validation";
import { locationReady } from "@/lib/location/ready";

export const dynamic = "force-dynamic";

type FileRow = { jobId: string | null; name: string; mime: string; data: Buffer | null; path: string | null };

const missing = () => new Response("Not found", { status: 404 });

/** Photos and files of a job, for whoever may open that job. Client documents are for managers only. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const member = await getMember();
  if (!member) return new Response("Unauthorized", { status: 401 });
  const { kind, id } = await params;
  if (!isUuid(id)) return missing();

  let rows: FileRow[] = [];
  if (kind === "request") {
    // One request can have several jobs: any the person may open will do.
    rows = await sql<FileRow[]>`
      select j.id as "jobId", a.file_name as name, a.mime_type as mime, null::bytea as data, null as path
      from request_attachments a
      join jobs j on true left join quotes q on q.id = j.quote_id
      where a.id = ${id} and coalesce(j.request_id, q.request_id) = a.request_id and j.company_id = ${member.companyId}
    `;
  } else if (kind === "client" && member.role === "admin") {
    rows = await sql<FileRow[]>`
      select null as "jobId", f.file_name as name, f.mime_type as mime, f.data, null as path
      from client_files f join clients c on c.id = f.client_id
      where f.id = ${id} and c.company_id = ${member.companyId}
    `;
  } else if (kind === "note" && (await fieldTablesReady())) {
    rows = await sql<FileRow[]>`
      select n.job_id as "jobId", p.file_name as name, p.mime_type as mime, p.data, p.storage_path as path
      from visit_note_photos p join visit_notes n on n.id = p.note_id
      where p.id = ${id} and n.company_id = ${member.companyId}
    `;
  } else if (kind === "signature" && (await fieldTablesReady())) {
    rows = await sql<FileRow[]>`
      select job_id as "jobId", 'signature.png' as name, 'image/png' as mime, image as data, null as path
      from visit_signatures where id = ${id} and image is not null and company_id = ${member.companyId}
    `;
  } else if (kind === "member" && (await locationReady())) {
    // Profile photos: the whole team sees each other's.
    rows = await sql<FileRow[]>`
      select null as "jobId", 'photo' as name, p.mime_type as mime, p.data, null as path
      from member_photos p join team_members m on m.id = p.member_id
      where p.member_id = ${id} and m.company_id = ${member.companyId}
    `;
  }

  let file: FileRow | null = null;
  for (const row of rows) {
    if (row.jobId === null || (await canOpenJob(member, row.jobId))) {
      file = row;
      break;
    }
  }
  if (!file) return missing();
  if (kind === "request") {
    const [bytes] = await sql<{ data: Buffer }[]>`select data from request_attachments where id = ${id}`;
    file.data = bytes?.data ?? null;
  }
  const body = file.path ? await loadPhoto(file.path) : file.data;
  if (!body) return missing();
  // Only images open in the page; anything else (HTML included) is downloaded, never run.
  const inline = /^image\/(jpeg|png|webp|gif|heic)$/.test(file.mime) || file.mime === "application/pdf";
  return new Response(body as unknown as BodyInit, {
    headers: {
      "content-type": file.mime,
      "x-content-type-options": "nosniff",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "cache-control": "private, max-age=3600",
    },
  });
}
