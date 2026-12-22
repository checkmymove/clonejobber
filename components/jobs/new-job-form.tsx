"use client";

import { useMemo, useRef, useState } from "react";
import {
  JobScheduleCard,
  savePendingSchedule,
  type ScheduleDefaults,
  type ScheduleVisit,
  type VisitValues,
} from "@/components/jobs/job-schedule-card";
import { useRouter } from "next/navigation";
import { createJob, saveJobAndConvert, saveJobAndPrepareSend, updateJob } from "@/lib/jobs/actions";
import { openSendDialog } from "@/components/funnel/send-dialog";
import { ClientSelect, ClientSummaryCard, clientDefaultAddress, type RichClient } from "@/components/funnel/client-select";
import { StickySaveBar } from "@/components/forms/sticky-save-bar";
import { TotalsEditor } from "@/components/funnel/totals-editor";
import { ServiceNameField } from "@/components/funnel/service-name-field";
import { BoldTextArea } from "@/components/bold-text";
import type { CatalogItem } from "@/components/quotes/quote-inline-cards";
import { formatPounds, padMoney } from "@/lib/format";
import { isPackingVisit } from "@/lib/jobs/visit-kinds";
import {
  Banknote,
  ChevronDown,
  FileText,
  Flag,
  Mail,
  MoreHorizontal,
} from "lucide-react";

const ink = "text-[#042b3c]";
const line = "border-[#d5dde1]";
const green = "#388623";
const ph = "placeholder:text-[#667880]";
const field = `h-11 w-full rounded-lg border ${line} bg-white px-3 text-[15px] ${ink} outline-none ${ph} focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20 disabled:bg-[#f7f8f8] disabled:text-[#8aa0a8]`;

type Line = { id: string; name: string; qty: string; price: string; description: string };

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-lg border ${line} bg-white p-4 sm:p-5`}>
      <h2 className={`text-[17px] font-bold ${ink}`}>{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function NewJobForm({
  clients,
  quoteId,
  requestId,
  jobId,
  initialClientId,
  initialPropertyAddress,
  initialTitle,
  initialJobNumber,
  initialNotes,
  initialRemindInvoice,
  initialLines,
  initialDiscount,
  initialTax,
  initialDeposit,
  today,
  team = [],
  catalog = [],
  quoteCards,
  schedule,
}: {
  /**
   * The job page's Schedule box (Packing / Removal service, date, times and team), filled in
   * here and saved with the job (new job, convert quote to job, edit job).
   */
  schedule: {
    packing: boolean;
    defaults: ScheduleDefaults;
    jobLabel: string;
    /** Edit job: the job's visits, edited in the box and saved with Update job. */
    visits?: ScheduleVisit[];
  };
  /** Converting a quote: its Collection, Delivery, Packing and Inventory boxes, shown in the visit. */
  quoteCards?: React.ReactNode;
  /** Products & Services, listed when the Name box of a line is clicked. */
  catalog?: CatalogItem[];
  clients: RichClient[];
  /** Address on the client card: the one picked on the quote or job, else the client's own. */
  initialPropertyAddress?: string;
  quoteId?: string;
  requestId?: string;
  jobId?: string;
  initialClientId?: string;
  initialTitle?: string;
  initialJobNumber?: string;
  initialNotes?: string;
  initialRemindInvoice?: boolean;
  initialLines?: { name: string; qty: string; price: string; description?: string }[];
  initialDiscount?: string;
  initialTax?: string;
  /** Required deposit from the quote, in pounds: shown under the total. */
  initialDeposit?: number;
  today: string;
  /** People from Team, offered in each visit's Assign list. */
  team?: { id: string; name: string }[];
}) {
  const [title] = useState(initialTitle ?? "");
  const [clientId, setClientId] = useState(initialClientId ?? "");
  // undefined until changed here: the saved (or carried-over) address is then kept.
  const [pickedAddress, setPickedAddress] = useState<string | undefined>(undefined);
  const shownAddress =
    pickedAddress ??
    (clientId === initialClientId ? initialPropertyAddress : undefined) ??
    "";
  const changeClient = (id: string) => {
    setClientId(id);
    const c = clients.find((x) => x.id === id);
    setPickedAddress(id === initialClientId ? undefined : c ? clientDefaultAddress(c) : "");
  };
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [jobNumber, setJobNumber] = useState(initialJobNumber ?? "682");
  const [salesperson, setSalesperson] = useState("");
  // Billing and Notes boxes are gone from this form; their values are kept as they were.
  const remindInvoice = initialRemindInvoice ?? true;
  const notes = initialNotes ?? "";
  const [discount, setDiscount] = useState(Number(initialDiscount) ? initialDiscount! : "");
  const [tax, setTax] = useState(Number(initialTax) ? initialTax! : "");
  const [lines, setLines] = useState<Line[]>(
    initialLines?.length
      ? initialLines.map((l, i) => ({
          id: `line-${i}`,
          name: l.name,
          qty: l.qty,
          price: l.price,
          description: l.description ?? "",
        }))
      : [{ id: "line-1", name: "", qty: "1", price: "", description: "" }],
  );

  // Schedule box: visits saved in its editors, created with the job.
  const [draftVisits, setDraftVisits] = useState<ScheduleVisit[]>(schedule.visits ?? []);
  const draftRef = useRef<ScheduleVisit[]>(schedule.visits ?? []);
  const saveDraftVisit = (visitId: string | null, values: VisitValues, newTitle?: string) => {
    const teamNames = new Map(team.map((m) => [m.id, m.name]));
    const patch = {
      assigneeText: values.memberIds.map((id) => teamNames.get(id)).filter(Boolean).join(", "),
      date: values.date,
      start: values.start,
      end: values.start ? values.end : "",
      anytime: !values.start,
      later: !values.date,
      memberIds: values.memberIds,
      instructions: values.instructions,
    };
    const next = visitId
      ? draftRef.current.map((v) => (v.id === visitId ? { ...v, ...patch } : v))
      : [
          ...draftRef.current,
          {
            id: `draft-${Date.now()}-${draftRef.current.length}`,
            title: newTitle ?? "",
            status: "scheduled",
            confirmed: false,
            ...patch,
          },
        ];
    draftRef.current = next;
    setDraftVisits(next);
  };

  const subtotal = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const qty = Number(line.qty.replace(",", ".")) || 0;
        const price = Number(line.price.replace(",", ".")) || 0;
        return sum + qty * price;
      }, 0),
    [lines],
  );

  const [savedJobId, setSavedJobId] = useState(jobId);
  const router = useRouter();

  async function submit(followUp?: "invoice" | "send") {
    setError("");
    setPending(true);
    // Editors still open in Schedule are saved first; sending the confirmation needs the dates.
    const flushed = await savePendingSchedule({ allowEmpty: followUp !== "send" });
    if (!flushed.ok) {
      setPending(false);
      setError(flushed.message ?? "Check the Schedule.");
      return;
    }
    // The job's own date follows its first visit: the removal when it has a date, else packing.
    const rank = (v: ScheduleVisit) => (!v.date ? 2 : isPackingVisit(v.title) ? 1 : 0);
    const scheduleVisits = [...draftRef.current]
      .sort((a, b) => rank(a) - rank(b))
      .map((v) => ({
        id: v.id,
        title: v.title,
        date: v.date ?? "",
        later: !v.date,
        start: v.start,
        end: v.end,
        anytime: !v.start.trim(),
        assignee: v.assigneeText,
        instructions: v.instructions,
      }));
    const payload = {
      clientId,
      propertyAddress: pickedAddress,
      quoteId,
      requestId,
      title,
      notes,
      remindInvoice,
      discount,
      tax,
      visits: scheduleVisits,
      lines: lines.map((l) => ({
        name: l.name,
        description: l.description,
        qty: l.qty,
        unitPrice: l.price,
      })),
    };
    const currentId = savedJobId;
    if (followUp === "send") {
      const prepared = await saveJobAndPrepareSend(currentId, payload);
      setPending(false);
      if (prepared.id) setSavedJobId(prepared.id);
      if (!prepared.ok || !prepared.draft) {
        setError(prepared.message || Object.values(prepared.errors ?? {})[0] || "Could not prepare the message.");
        return;
      }
      openSendDialog({ draft: prepared.draft, doneHref: `/servicos/${prepared.draft.id}` });
      return;
    }
    const result =
      followUp === "invoice"
        ? await saveJobAndConvert(currentId, payload)
        : currentId
          ? await updateJob(currentId, payload)
          : await createJob(payload);
    setPending(false);
    if (result && !result.ok) {
      setError(result.message || Object.values(result.errors ?? {})[0] || "Could not save job.");
    }
  }

  return (
    <form
      className="space-y-5 pb-24"
      onSubmit={async (event) => {
        event.preventDefault();
        await submit();
      }}
    >
      <div className="flex items-center gap-2">
        <Flag size={18} style={{ color: green }} />
        <h1 className={`text-[26px] font-bold tracking-tight ${ink}`}>
          {jobId ? "Edit job" : "New job"}
        </h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
        {initialClientId ? (
          // The client comes from the quote or the saved job and can't be swapped here;
          // the address can, among the client's properties and request addresses.
          (() => {
            const c = clients.find((x) => x.id === clientId);
            return c ? (
              <ClientSummaryCard client={c} address={shownAddress} onAddressChange={setPickedAddress} />
            ) : (
              <div className={`rounded-lg border ${line} bg-white p-4`}>
                <p className="text-[13px] text-[#5d6f78]">Client</p>
                <p className={`mt-0.5 text-[17px] font-bold ${ink}`}>—</p>
              </div>
            );
          })()
        ) : (
          <ClientSelect
            clients={clients}
            value={clientId}
            onChange={changeClient}
            address={shownAddress}
            onAddressChange={setPickedAddress}
          />
        )}
        <div className="space-y-3">
          <div className="grid grid-cols-[88px_1fr] items-center gap-3">
            <span className="text-sm text-[#5d6f78]">Job #</span>
            <input
              aria-label="Job"
              value={jobNumber}
              disabled={!!jobId}
              onChange={(event) => setJobNumber(event.target.value)}
              className={field}
            />
          </div>
          <label className="grid grid-cols-[88px_1fr] items-center gap-3">
            <span className="text-sm text-[#5d6f78]">Salesperson</span>
            <span className="relative block">
              <select
                aria-label="Salesperson"
                value={salesperson}
                onChange={(event) => setSalesperson(event.target.value)}
                className={`${field} appearance-none pr-9 ${salesperson ? "" : "text-[#667880]"}`}
              >
                <option value="">Select a salesperson</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </span>
          </label>
          <div className="flex items-center justify-between pl-[100px]">
            <span className="text-sm text-[#5d6f78]">Customise</span>
            <button
              type="button"
              className="h-8 rounded-md border px-3 text-sm font-semibold"
              style={{ borderColor: green, color: green }}
            >
              Add field
            </button>
          </div>
        </div>
      </div>

      <JobScheduleCard
        onDraftSave={saveDraftVisit}
        jobLabel={schedule.jobLabel}
        visits={draftVisits}
        team={team}
        defaults={schedule.defaults}
        today={today}
        packing={schedule.packing}
        className="rounded-lg"
      />
      {quoteCards}

      <SectionCard title="Product / Service">
        <div className="space-y-3">
          {lines.map((line, index) => {
            const qty = Number(line.qty.replace(",", ".")) || 0;
            const price = Number(line.price.replace(",", ".")) || 0;
            return (
              // A rule between items, so Packing Service sits apart from Driver + Helper.
              <div key={line.id} className={`space-y-2 ${index > 0 ? "border-t border-[#d5dde1] pt-4" : ""}`}>
                <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_110px_150px_110px_auto]">
                  <ServiceNameField
                    ariaLabel="Name"
                    placeholder="Name"
                    value={line.name}
                    catalog={catalog}
                    onChange={(name) =>
                      setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, name } : row)))
                    }
                    onPick={(item) =>
                      setLines((rows) =>
                        rows.map((row) =>
                          row.id === line.id
                            ? { ...row, name: item.name, description: item.description, price: padMoney(item.price) }
                            : row,
                        ),
                      )
                    }
                    className={field}
                  />
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[#8aa0a8]">Quantity</span>
                    <input
                      aria-label="Quantity"
                      value={line.qty}
                      onChange={(event) =>
                        setLines((rows) =>
                          rows.map((row) => (row.id === line.id ? { ...row, qty: event.target.value } : row)),
                        )
                      }
                      className={field}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[#8aa0a8]">Unit price</span>
                    <input
                      aria-label="Unit price"
                      value={line.price}
                      placeholder="£ 0.00"
                      onChange={(event) =>
                        setLines((rows) =>
                          rows.map((row) => (row.id === line.id ? { ...row, price: event.target.value } : row)),
                        )
                      }
                      onBlur={(event) => {
                        const price = padMoney(event.target.value);
                        setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, price } : row)));
                      }}
                      className={field}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[#8aa0a8]">Total</span>
                    <div className={`flex h-11 items-center justify-end rounded-lg border ${line} px-3 text-[15px] ${ink}`}>
                      {formatPounds(qty * price)}
                    </div>
                  </label>
                  <button type="button" aria-label="More item options" className="mb-1 grid h-11 w-9 place-items-center text-[#5d6f78]">
                    <MoreHorizontal size={18} />
                  </button>
                </div>
                <BoldTextArea
                  ariaLabel="Description"
                  value={line.description}
                  onChange={(description) =>
                    setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, description } : row)))
                  }
                  editorClassName="min-h-[88px]"
                />
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() =>
            setLines((rows) => [...rows, { id: `line-${Date.now()}`, name: "", qty: "1", price: "", description: "" }])
          }
          className="mt-4 h-9 rounded-lg px-3 text-sm font-semibold text-white"
          style={{ background: green }}
        >
          Add line item
        </button>
        <div className="mt-5 flex justify-end">
          <TotalsEditor
            subtotal={subtotal}
            discount={discount}
            onDiscount={setDiscount}
            tax={tax}
            onTax={setTax}
            taxLabel="VAT"
            // No VAT on jobs; the row only shows when the quote or job already carries an amount.
            showTax={Number(initialTax) > 0}
            totalLabel="Total price"
            depositFixed={initialDeposit}
          />
        </div>
      </SectionCard>

      <StickySaveBar
        cancelHref={savedJobId ? `/servicos/${savedJobId}` : quoteId ? `/cotacoes/${quoteId}` : "/servicos"}
        error={error}
        pending={pending}
        saveLabel={jobId ? "Update job" : "Save job"}
        menuItems={[
          {
            label: "Send Job Confirmation",
            icon: <Mail size={18} />,
            onClick: () => void submit("send"),
          },
          ...(quoteId && clientId
            ? [
                {
                  label: "Collect Deposit",
                  icon: <Banknote size={18} />,
                  onClick: () =>
                    router.push(
                      `/pagamentos/novo?${new URLSearchParams({
                        clientId,
                        quoteId,
                        kind: "deposit",
                        returnTo: savedJobId ? `/servicos/${savedJobId}` : `/servicos/novo?quoteId=${quoteId}`,
                      })}`,
                    ),
                },
              ]
            : []),
          {
            label: "Convert to Invoice",
            icon: <FileText size={18} style={{ color: green }} />,
            onClick: () => void submit("invoice"),
          },
        ]}
      />
    </form>
  );
}
