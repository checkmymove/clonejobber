import { notFound } from "next/navigation";
import { listClientsForSelect } from "@/lib/clients/queries";
import { COMPANY_SLUG, getCompanyId } from "@/lib/company";
import { penceToInput, toDateInput, todayLondonInput } from "@/lib/format";
import { getJobDetail, getJobPrefillFromQuote } from "@/lib/jobs/queries";
import { NewJobForm } from "@/components/jobs/new-job-form";
import { getVisitMembers, listTeam } from "@/lib/team/queries";
import { parseMoveClock } from "@/lib/funnel/engine";
import { estimatedMinutes } from "@/lib/jobs/visit-kinds";
import { getRequestDetail } from "@/lib/requests/queries";
import { listCatalog } from "@/lib/products/queries";

export const dynamic = "force-dynamic";

export default async function EditServicoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const j = await getJobDetail(id);
  if (!j) notFound();

  const [clients, team, fromQuote, catalog, visitMembers, request] = await Promise.all([
    listClientsForSelect(COMPANY_SLUG),
    listTeam(COMPANY_SLUG),
    // A job created from a quote starts without a visit: the visit then takes the
    // moving date and time already set on the request / quote.
    j.quote_id ? getJobPrefillFromQuote(j.quote_id) : null,
    getCompanyId().then(listCatalog),
    getVisitMembers(j.visits.map((v) => v.id)),
    j.linked_request_id ? getRequestDetail(j.linked_request_id) : null,
  ]);

  // Same Schedule box as the job page; changes are saved with Update job.
  const schedule = {
    packing: j.needs_packing,
    defaults: {
      date: j.move_date ?? "",
      start: parseMoveClock(j.move_time),
      durationMinutes: estimatedMinutes(request?.estimated_hours ?? []),
    },
    jobLabel: `${j.client_name} - ${j.title || "Job"}`,
    visits: j.visits.map((v) => ({
      id: v.id,
      title: v.title,
      instructions: v.instructions,
      date: toDateInput(v.visit_date) || null,
      start: v.start_time,
      end: v.end_time,
      anytime: v.anytime,
      later: v.later,
      status: v.status,
      confirmed: v.confirmed_by_client,
      memberIds: visitMembers.get(v.id)?.map((m) => m.id) ?? [],
      assigneeText: v.assignee,
    })),
  };

  return (
    <div className="min-h-[calc(100dvh-6.5rem)] rounded-2xl bg-white px-6 py-8 sm:px-10">
      <div>
        <NewJobForm
          clients={clients}
          team={team.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name }))}
          catalog={catalog}
          schedule={schedule}
          jobId={j.id}
          quoteId={j.quote_id ?? undefined}
          requestId={j.request_id ?? undefined}
          initialClientId={j.client_id}
          initialTitle={j.title}
          initialJobNumber={j.number}
          initialNotes={j.notes}
          initialRemindInvoice={j.remind_invoice}
          initialVisits={
            j.visits.length
              ? j.visits.map((v) => ({
                  id: v.id,
                  title: v.title,
                  date: toDateInput(v.visit_date) || todayLondonInput(),
                  later: v.later,
                  start: v.start_time,
                  end: v.end_time,
                  anytime: v.anytime,
                  assignee: v.assignee,
                  instructions: v.instructions,
                }))
              : fromQuote?.visits
          }
          initialLines={j.lines.map((l) => ({
            name: l.name,
            description: l.description,
            qty: String(l.quantity),
            price: penceToInput(l.unitPrice),
          }))}
          initialDiscount={penceToInput(j.discount)}
          initialTax={penceToInput(j.tax)}
          initialDeposit={fromQuote ? fromQuote.deposit / 100 : undefined}
          today={todayLondonInput()}
        />
      </div>
    </div>
  );
}
