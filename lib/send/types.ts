/** One "Send email & text" for requests, quotes, jobs, invoices and payment receipts. Safe for client components. */

export type SendKind = "request" | "quote" | "job" | "invoice" | "payment";

export const SEND_KIND_LABEL: Record<SendKind, string> = {
  request: "request",
  quote: "quote",
  job: "job",
  invoice: "invoice",
  payment: "receipt",
};

/** The card at the top of the email, as Jobber shows it (heading, amount, View button). */
export type EmailCard = {
  heading: string;
  amount?: string;
  amountNote?: string;
  buttonLabel?: string;
};

export type SendDraft = {
  kind: SendKind;
  id: string;
  number: string;
  clientName: string;
  companyName: string;
  logoUrl: string;
  viewUrl: string | null;
  card: EmailCard;
  email: { to: string; subject: string; message: string };
  sms: { to: string; message: string };
  /** File name of the PDF attached to the email, or null when the document has none. */
  attachment: string | null;
  /** False until an SMS provider is connected; texts are then only logged. */
  smsReady: boolean;
  /** PAST DUE or PAID watermark on the email (and on the attached invoice PDF). */
  stamp?: "past_due" | "paid";
  /**
   * Job with packing: this draft is the packing confirmation and `secondary` the removal
   * (collection) confirmation. One Send delivers both, to the same email and phone.
   */
  secondary?: {
    primaryLabel: string;
    label: string;
    card: EmailCard;
    email: { subject: string; message: string };
    sms: { message: string };
  };
};

export type ChannelResult = { ok: boolean; message?: string };

export type SendOutcome = {
  ok: boolean;
  message?: string;
  email?: ChannelResult;
  sms?: ChannelResult;
  /** Job with packing: the removal confirmation sent with the packing one. */
  secondaryEmail?: ChannelResult;
  secondarySms?: ChannelResult;
};

/** SMS segments: 160 characters for GSM text, 70 once a character needs Unicode. */
export function smsSegments(text: string): { length: number; segments: number } {
  const unicode = /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅå_ÆæßÉÄÖÑÜ§¿äöñüà€]/.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const length = [...text].length;
  return { length, segments: length <= single ? 1 : Math.ceil(length / multi) };
}

/** "You've attached 0.00 MB of the 20.00 MB limit." Gmail's upload send takes up to 35 MB encoded. */
export const ATTACHMENT_LIMIT_BYTES = 20 * 1024 * 1024;
/** One file can use the whole limit: it is uploaded in chunks. */
export const ATTACHMENT_FILE_MAX_BYTES = ATTACHMENT_LIMIT_BYTES;
/** Each upload request stays under Vercel's 4.5 MB function body limit. */
export const ATTACHMENT_CHUNK_BYTES = 3 * 1024 * 1024;
export const ATTACHMENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

export type SendAttachment = { id: string; name: string; size: number; type: string };
