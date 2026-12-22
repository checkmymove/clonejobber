import "server-only";
import type { ClientChoice } from "@/components/app/client-picker";
import type { CatalogChoice } from "@/components/app/lines-editor";
import type { Member } from "@/lib/auth/member";
import { listClientsForSelect } from "@/lib/clients/queries";
import { penceToInput } from "@/lib/format";
import type { ParsedLine } from "@/lib/funnel/money";
import { listCatalog } from "@/lib/products/queries";
import { buildSendDraft } from "@/lib/send/drafts";
import type { SendKind } from "@/lib/send/types";
import { listTeam } from "@/lib/team/queries";

/** Choices the manager's forms offer: the same lists as on the desktop. */
export async function clientChoices(member: Member): Promise<ClientChoice[]> {
  const clients = await listClientsForSelect(member.companySlug);
  return clients.map((c) => ({
    id: c.id, name: `${c.first_name} ${c.last_name}`.trim() || c.email, phone: c.phone,
    address: c.address_line ?? "", postcode: c.postcode ?? "",
  }));
}

export async function catalogChoices(member: Member): Promise<CatalogChoice[]> {
  return (await listCatalog(member.companyId)).map((c) => ({ id: c.id, name: c.name, description: c.description, price: c.price }));
}

export async function teamChoices(member: Member): Promise<{ id: string; name: string }[]> {
  return (await listTeam(member.companySlug)).map((m) => ({ id: m.id, name: m.name }));
}

export const lineInputs = (lines: ParsedLine[]) =>
  lines.map((l) => ({ name: l.name, qty: String(l.quantity), unitPrice: penceToInput(l.unitPrice), description: l.description }));

/** Amount in pounds for an input; empty when zero. */
export const amountInput = (pence: number) => (pence ? penceToInput(pence) : "");

/** What the Send sheet starts from; null when the document can't be sent. */
export async function sendDraftFor(kind: SendKind, id: string) {
  const prepared = await buildSendDraft(kind, id);
  return prepared.ok ? { ...prepared.draft.email, attachment: prepared.draft.attachment, also: prepared.draft.secondary?.label } : null;
}
