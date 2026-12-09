import "server-only";
import { sql } from "@/lib/db";

export type MediaStage = "request" | "quote" | "job";

export interface FunnelMediaItem {
  id: string;
  name: string;
  stage: MediaStage;
  /** "client" = uploaded by the client on the request form; "sent" = attached to an email we sent. */
  origin: "client" | "sent";
  url: string;
  created_at: string;
}

/**
 * Every photo from the earlier funnel stages of a document: the client's request
 * uploads plus images attached when the request, quote or job was sent.
 */
export async function getFunnelMedia(input: {
  companyId: string | null;
  requestId: string | null;
  quoteId: string | null;
  jobId: string | null;
}): Promise<FunnelMediaItem[]> {
  const { companyId, requestId, quoteId, jobId } = input;
  const [uploads, sent] = await Promise.all([
    requestId
      ? sql<{ id: string; file_name: string; created_at: Date }[]>`
          select id, file_name, created_at from request_attachments
          where request_id = ${requestId} and mime_type like 'image/%'
          order by created_at, file_name
        `
      : [],
    companyId && (requestId || quoteId || jobId)
      ? sql<{ id: string; file_name: string; kind: MediaStage; created_at: Date }[]>`
          select id, file_name, kind, created_at from send_attachments
          where company_id = ${companyId}
            and mime_type like 'image/%'
            and octet_length(data) = file_size
            and ((kind = 'request' and document_id = ${requestId})
              or (kind = 'quote' and document_id = ${quoteId})
              or (kind = 'job' and document_id = ${jobId}))
          order by created_at, file_name
        `
      : [],
  ]);

  return [
    ...uploads.map((f) => ({
      id: f.id,
      name: f.file_name,
      stage: "request" as const,
      origin: "client" as const,
      url: `/api/requests/${requestId}/files/${f.id}`,
      created_at: new Date(f.created_at).toISOString(),
    })),
    ...sent.map((f) => ({
      id: f.id,
      name: f.file_name,
      stage: f.kind,
      origin: "sent" as const,
      url: `/api/send-attachments/${f.id}`,
      created_at: new Date(f.created_at).toISOString(),
    })),
  ];
}
