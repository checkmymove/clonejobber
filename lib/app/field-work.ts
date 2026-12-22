import "server-only";
import { sql } from "@/lib/db";
import { fieldTablesReady } from "@/lib/app/access";

export type FieldSignature = { id: string; visitId: string; signed: boolean; statement: string; skipReason: string; by: string; at: string };
export type FieldNote = { id: string; content: string; author: string; at: string; photos: { href: string; name: string }[] };

/** Signatures, notes and photos of a job, for the desktop job page (the owner only). */
export async function getJobFieldWork(jobId: string): Promise<{ signatures: FieldSignature[]; notes: FieldNote[] }> {
  if (!(await fieldTablesReady())) return { signatures: [], notes: [] };
  const [signatures, notes] = await Promise.all([
    sql<(Omit<FieldSignature, "at"> & { at: Date })[]>`
      select id, visit_id as "visitId", image is not null as signed, statement, skip_reason as "skipReason",
             collected_by_name as by, collected_at as at
      from visit_signatures where job_id = ${jobId} order by collected_at desc
    `,
    sql<(Omit<FieldNote, "at" | "photos"> & { at: Date; photos: { id: string; name: string }[] })[]>`
      select n.id, n.content, n.author_name as author, n.created_at as at,
             coalesce((select json_agg(json_build_object('id', p.id, 'name', p.file_name) order by p.created_at)
                       from visit_note_photos p where p.note_id = n.id), '[]'::json) as photos
      from visit_notes n where n.job_id = ${jobId} order by n.created_at desc
    `,
  ]);
  return {
    signatures: signatures.map((s) => ({ ...s, at: new Date(s.at).toISOString() })),
    notes: notes.map((n) => ({
      ...n,
      at: new Date(n.at).toISOString(),
      photos: n.photos.map((p) => ({ href: `/app/files/note/${p.id}`, name: p.name })),
    })),
  };
}
