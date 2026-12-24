import Link from "next/link";
import { DirectionsLink } from "@/components/app/directions-link";
import { locate, type LatLng } from "@/lib/geo/geocode";
import { PropertyExtrasButton } from "@/components/properties/property-extras-button";
import { formatCustomValue, type CustomFieldType } from "@/lib/properties/custom-fields";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  ClipboardCheck,
  Contact,
  CreditCard,
  FileText,
  Hammer,
  Inbox,
  ListTodo,
  Mail,
  MapPin,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Truck,
  Upload,
  UserRound,
  Wallet,
} from "lucide-react";
import { sql } from "@/lib/db";
import { cn } from "@/lib/cn";
import { formatPounds } from "@/lib/format";
import { getCompanyName } from "@/lib/company";
import {
  addAppointment,
  addContact,
  addNote,
  addProperty,
  addTag,
  deleteClientFile,
  deleteContact,
  deleteNote,
  deleteProperty,
  logMessage,
  removeTag,
  setAppointmentStatus,
  updateProfile,
  updateProperty,
  uploadClientFile,
} from "@/lib/clients/crm-actions";
import {
  getClientFiles,
  getClientFinancials,
  getClientLeadSources,
  getCommunications,
  getContacts,
  getCrmClient,
  getLastCommunication,
  getNotes,
  getProperties,
  getTags,
  getWorkOverview,
  type WorkItem,
} from "@/lib/clients/crm-queries";
import {
  getClientBilling,
  getClientSchedule,
  getRecentPricing,
  getRequestProperties,
  type ScheduleKind,
  type ScheduleRow,
} from "@/lib/clients/detail-queries";
import { htmlToText } from "@/lib/clients/html-text";
import { ClickableRow } from "@/components/clickable-row";
import {
  ChipMulti,
  ChipSelect,
  DialogButton,
  LinkSelect,
  MenuButton,
  ghostButton,
  iconButton,
} from "@/components/clients/client-view";
import {
  ActionMenu,
  CommunicationList,
  MediaGallery,
  NotesCard,
  TagsCard,
  type CommRow,
  type MediaFile,
} from "@/components/clients/client-panels";
import {
  AppointmentForm,
  ContactForm,
  FileUploadForm,
  MessageForm,
  ProfileForm,
  PropertyForm,
} from "@/components/clients/crm-forms";

export const dynamic = "force-dynamic";

// Client page, modelled on Jobber's client view (observed 9 Dec 2026):
// header with metadata, tabs Client information / Communication / Files and
// media, and a right panel with Overview, Tags, Last communication and Notes.

const STATUS_LABEL: Record<string, string> = {
  lead: "Lead",
  active: "Active",
  inactive: "Inactive",
  archived: "Archived",
};

const TERMS_LABEL: Record<string, string> = {
  due_on_receipt: "Due upon receipt",
  net_7: "Net 7",
  net_15: "Net 15",
  net_30: "Net 30",
  custom: "Custom",
};

const ink = "text-[#032b3a]";
const text = "text-[#233d48]";
const soft = "text-[#49646f]";
const card = "rounded-lg border border-[#dadfe2] bg-white";
const h3 = cn("text-xl font-bold", ink);
const th = cn("px-4 py-3.5 text-left text-sm font-bold", text);
const td = "px-4 py-3.5 align-middle";

const KIND_ICON: Record<WorkItem["kind"], { icon: typeof Inbox; tone: string; label: string }> = {
  request: { icon: Inbox, tone: "text-[#b25d0a]", label: "Requests" },
  quote: { icon: FileText, tone: "text-[#a6314a]", label: "Quotes" },
  job: { icon: Hammer, tone: "text-[#4b8f1f]", label: "Jobs" },
  invoice: { icon: ReceiptText, tone: "text-[#2b5bb5]", label: "Invoices" },
};
const KIND_WORD: Record<WorkItem["kind"], string> = { request: "Request", quote: "Quote", job: "Job", invoice: "Invoice" };
const KIND_HREF: Record<WorkItem["kind"], string> = {
  request: "/solicitacoes",
  quote: "/cotacoes",
  job: "/servicos",
  invoice: "/faturas",
};

const SCHEDULE_ICON: Record<ScheduleKind, { icon: typeof Inbox; tone: string }> = {
  assessment: { icon: ClipboardCheck, tone: "text-[#b25d0a]" },
  task: { icon: ListTodo, tone: "text-[#2b5bb5]" },
  event: { icon: CalendarDays, tone: "text-[#6a4fb5]" },
  visit: { icon: Truck, tone: "text-[#4b8f1f]" },
  reminder: { icon: Bell, tone: "text-[#d24232]" },
};

/** Jobber status pill: soft background, coloured dot. */
function StatusPill({ status, label }: { status: string; label: string }) {
  const tone =
    ["overdue", "rejected", "failed", "bad_debt"].includes(status)
      ? { bg: "bg-[#faecea]", dot: "bg-[#d24232]", text: "text-[#7a0c00]" }
      : ["approved", "paid", "done", "active", "quoted", "converted"].includes(status)
        ? { bg: "bg-[#e7f0e5]", dot: "bg-[#388523]", text: "text-[#1a430f]" }
        : ["new", "review", "changes_requested", "in_progress", "lead"].includes(status)
          ? { bg: "bg-[#fdf3dc]", dot: "bg-[#d9a400]", text: "text-[#5c4300]" }
          : ["sent", "scheduled"].includes(status)
            ? { bg: "bg-[#e5eefa]", dot: "bg-[#3d74d4]", text: "text-[#173d7a]" }
            : { bg: "bg-[#eef1f2]", dot: "bg-[#8a9ba3]", text: "text-[#032b3a]" };
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full pl-2 pr-2.5 text-xs", tone.bg, tone.text)}>
      <span className={cn("h-2 w-2 rounded-full", tone.dot)} aria-hidden />
      {label}
    </span>
  );
}

function CardHeader({ title, action, id }: { title: string; action?: ReactNode; id?: string }) {
  return (
    <div className="flex min-h-[72px] items-center justify-between gap-3 px-4 py-4">
      <h3 id={id} className={h3}>
        {title}
      </h3>
      {action}
    </div>
  );
}

/** Filter pills Requests / Quotes / Jobs / Invoices; clicking the selected one clears it. */
function KindChips({
  selected,
  hrefFor,
}: {
  selected: WorkItem["kind"] | null;
  hrefFor: (kind: WorkItem["kind"] | undefined) => string;
}) {
  return (["request", "quote", "job", "invoice"] as const).map((k) => {
    const I = KIND_ICON[k];
    const on = selected === k;
    return (
      <Link
        key={k}
        href={hrefFor(on ? undefined : k)}
        scroll={false}
        aria-current={on ? "true" : undefined}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm",
          ink,
          on ? "border-transparent bg-[#dcdad5]" : "border-[#dadfe2] bg-white hover:bg-[#f4f6f6]",
        )}
      >
        <I.icon size={20} className={I.tone} />
        {I.label}
      </Link>
    );
  });
}

/** Thin banner card (Contacts, Payment methods). */
function Banner({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <section className={cn(card, "flex items-center gap-4 p-4")}>
      <span className={text}>{icon}</span>
      <span className="h-6 w-px bg-[#dadfe2]" aria-hidden />
      <p className={cn("min-w-0 flex-1 text-sm", text)}>
        <span className={cn("font-bold", ink)}>{title}</span> - {body}
      </p>
      {action}
    </section>
  );
}

const fmtLong = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }).format(
    typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d,
  );
const fmtNum = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/London" }).format(
    typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d,
  );
const fmtStamp = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Europe/London",
  })
    .format(new Date(d));
const fmtShort = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(d));
const fmtTime = (hhmm: string) => {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "am" : "pm"}`;
};
/** Jobber shows money with pence: £525.00. */
const formatGBP = (pence: number) => formatPounds(pence / 100);
const shortRef = (ref: string) => `#${ref.replace(/^[A-Z]+-/i, "")}`;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

type Tab = "info" | "communication" | "media";

/** Comma list with `v` added or removed; undefined when it ends empty. */
const toggle = (list: string[], v: string) =>
  (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]).join(",") || undefined;
type SP = Record<string, string | undefined>;

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SP>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab =
    sp.tab === "communication" ? "communication" : sp.tab === "media" || sp.tab === "files" ? "media" : "info";

  const c = await getCrmClient(id);
  if (!c) notFound();

  // Work overview filters; the type one also narrows the Communication tab.
  const scope = sp.scope === "all" ? "all" : "active";
  const typeKey = (["request", "quote", "job", "invoice"] as const).find((t) => t === sp.type) ?? null;
  // Client schedule filters.
  const stype = (["request", "quote", "job", "invoice"] as const).find((t) => t === sp.stype) ?? null;
  const sstatus = (["scheduled", "overdue", "done", "cancelled"] as const).find((t) => t === sp.sstatus) ?? null;
  // Files filters.
  const fsrc = (sp.src ?? "").split(",").filter((x): x is "client" | "request" => x === "client" || x === "request");
  const fkinds = (sp.ftype ?? "").split(",").filter((x): x is "images" | "documents" => x === "images" || x === "documents");
  const fkind = fkinds.length === 1 ? fkinds[0] : "all";
  const fdate = (["7", "30", "365"] as const).find((d) => d === sp.date) ?? null;
  const fq = (sp.q ?? "").slice(0, 100);
  const perPage = [50, 75, 100].includes(Number(sp.per)) ? Number(sp.per) : 50;
  const filePage = Math.max(1, Number(sp.page ?? 1) || 1);

  const [
    properties,
    contacts,
    work,
    financials,
    billing,
    schedule,
    pricing,
    comms,
    lastComm,
    files,
    notes,
    tags,
    referrals,
    companyName,
    leadSources,
  ] = await Promise.all([
    getProperties(id),
    getContacts(id),
    tab === "info"
      ? getWorkOverview(id, typeKey ? [typeKey] : ["request", "quote", "job", "invoice"], scope)
      : Promise.resolve({ items: [] as WorkItem[] }),
    getClientFinancials(id),
    tab === "info" ? getClientBilling(id) : Promise.resolve([]),
    tab === "info" ? getClientSchedule(id) : Promise.resolve([] as ScheduleRow[]),
    tab === "info" ? getRecentPricing(id) : Promise.resolve([]),
    tab === "communication" ? getCommunications(id, typeKey) : Promise.resolve([]),
    getLastCommunication(id),
    tab === "media"
      ? getClientFiles(
          id,
          {
            sources: fsrc,
            kind: fkind,
            q: fq,
            since: fdate ? new Date(Date.now() - Number(fdate) * 86_400_000) : null,
          },
          perPage,
          (filePage - 1) * perPage,
        )
      : Promise.resolve({ files: [], total: 0 }),
    getNotes(id),
    getTags(id),
    // Referrals need migration 0027; before it runs the card is just empty.
    sql<{ id: string; name: string; contact: string; note: string; created_at: string }[]>`
      select id, name, contact, note, created_at from referrals where client_id = ${id} order by created_at desc limit 20
    `.catch(() => []),
    getCompanyName(),
    getClientLeadSources(id),
  ]);

  // Addresses from the client's requests (collection / delivery) not yet saved as properties.
  const { unsaved: requestProps, savedDates } =
    tab === "info" ? await getRequestProperties(id, properties) : { unsaved: [], savedDates: {} };

  const mapAddress = (street: string, city: string, postcode: string) => [street, city, postcode].filter(Boolean).join(", ");
  const places = tab === "info"
    ? await locate([
        ...properties.map((p) => mapAddress(p.address_line, p.city, p.postcode)),
        ...requestProps.map((r) => mapAddress(r.address, "", r.postcode)),
      ])
    : new Map<string, LatLng>();
  const directions = (address: string) => (
    <DirectionsLink address={address} place={places.get(address) ?? null} className={ghostButton}>
      <MapPin size={20} />
    </DirectionsLink>
  );

  const fullName = `${c.title ? c.title + " " : ""}${c.first_name} ${c.last_name}`.trim();
  const base = `/clientes/${id}`;
  /** Current URL with some params changed (empty values dropped). */
  const href = (over: SP) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };

  const profileForm = (
    <ProfileForm
      action={updateProfile.bind(null, id)}
      leadSources={leadSources}
      defaults={{
        title: c.title,
        firstName: c.first_name,
        lastName: c.last_name,
        companyName: c.company_name ?? "",
        clientType: c.client_type,
        status: c.status,
        email: c.email,
        phone: c.phone,
        phoneMobile: c.phone_mobile,
        paymentTerms: c.payment_terms,
        paymentTermsCustom: c.payment_terms_custom ?? "",
        askForReview: c.ask_for_review,
        leadSourceId: c.lead_source_id ?? "",
      }}
    />
  );

  const createItems = (["request", "quote", "job", "invoice"] as const).map((k) => {
    const I = KIND_ICON[k];
    return {
      label: KIND_WORD[k],
      icon: <I.icon size={20} className={I.tone} />,
      href:
        k === "request"
          ? "/solicitacoes/novo"
          : k === "quote"
            ? `/cotacoes/novo?clientId=${id}`
            : k === "job"
              ? `/servicos/novo?clientId=${id}`
              : `/faturas/novo?clientId=${id}`,
    };
  });

  const termsLabel =
    c.payment_terms === "custom" ? c.payment_terms_custom || "Custom" : (TERMS_LABEL[c.payment_terms] ?? c.payment_terms);
  const meta = (k: string, v: ReactNode) => (
    <div key={k} className="grid grid-cols-[128px_1fr] gap-2 border-b border-[#dadfe2] py-3.5 text-sm last:border-0">
      <dt className={soft}>{k}</dt>
      <dd className={cn("min-w-0 break-words", text)}>{v}</dd>
    </div>
  );
  const phoneLink = (p: string) => (
    <a href={`tel:${p.replace(/\s/g, "")}`} className="text-[#388523] underline underline-offset-2">
      {p}
    </a>
  );

  return (
    <div className="overflow-clip rounded-2xl border border-[#dadfe2] bg-white">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* ------------------------------------------------------------ main */}
        <div className="min-w-0">
          <header className="border-b border-[#dadfe2] px-5 pb-6 pt-6 sm:px-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CircleUserRound size={20} className={text} aria-hidden />
                <StatusPill status={c.status} label={STATUS_LABEL[c.status] ?? c.status} />
                {c.client_type === "company" ? <StatusPill status="sent" label="Company" /> : null}
              </div>
              <div className="flex items-center gap-2">
                <DialogButton
                  title={`Message ${c.first_name}`}
                  ariaLabel="Email client"
                  className={iconButton}
                  label={<Mail size={20} />}
                >
                  <MessageForm action={logMessage.bind(null, id)} />
                </DialogButton>
                <MenuButton
                  ariaLabel="More"
                  className={iconButton}
                  label={<span className="text-lg font-bold leading-none">···</span>}
                  items={[
                    { label: "Edit client details", icon: <Pencil size={18} />, dialog: { title: "Edit client", content: profileForm } },
                    { label: "Log a text message", icon: <Mail size={18} />, dialog: { title: "Log text message", content: <MessageForm action={logMessage.bind(null, id)} defaultChannel="sms" /> } },
                    { label: "Back to clients", icon: <ChevronLeft size={18} />, href: "/clientes" },
                  ]}
                />
                <MenuButton
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#388523] bg-[#388523] px-4 text-sm font-semibold text-white hover:bg-[#2f721d]"
                  label={
                    <>
                      <Plus size={18} /> Create
                    </>
                  }
                  items={createItems}
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <h1 className={cn("min-w-0 text-[30px] font-black leading-tight tracking-tight sm:text-[36px]", ink)}>
                {fullName}
              </h1>
              <DialogButton title="Edit client" ariaLabel="Edit client details" className={ghostButton} label={<Pencil size={20} />}>
                {profileForm}
              </DialogButton>
            </div>
            {c.company_name ? <p className={cn("text-sm", soft)}>{c.company_name}</p> : null}
            <div className="mt-4 grid grid-cols-1 gap-x-4 md:grid-cols-2">
              <dl>
                {meta("Main phone", phoneLink(c.phone))}
                {c.phone_mobile ? meta("Mobile phone", phoneLink(c.phone_mobile)) : null}
                {meta(
                  "Main email",
                  <a href={`mailto:${c.email}`} className="text-[#388523] underline underline-offset-2">
                    {c.email}
                  </a>,
                )}
              </dl>
              <dl>
                {meta("Payment terms", termsLabel)}
                {meta("Lead source", c.lead_source ?? "—")}
                {meta("Ask for a review", c.ask_for_review ? "Yes" : "No")}
              </dl>
            </div>
          </header>

          <div className="px-5 py-8 sm:px-8">
            {/* Tabs stick under the app header while the page scrolls, as in Jobber. */}
            <div className="sticky top-16 z-10 -mx-5 mb-4 bg-white px-5 pt-2 sm:-mx-8 sm:px-8 lg:top-[76px]">
            <ul role="tablist" className="flex gap-6 border-b border-[#dadfe2]">
              {(
                [
                  ["info", "Client information"],
                  ["communication", "Communication"],
                  ["media", "Files and media"],
                ] as const
              ).map(([key, label]) => (
                <li key={key} role="presentation">
                  <Link
                    role="tab"
                    aria-selected={tab === key}
                    href={key === "info" ? base : `${base}?tab=${key}`}
                    scroll={false}
                    className={cn(
                      "-mb-px block border-b-[3px] px-2 pb-2.5 pt-2 text-base font-semibold",
                      tab === key ? "border-[#388523] text-[#032b3a]" : "border-transparent text-[#49646f] hover:text-[#032b3a]",
                    )}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            </div>

            <section role="tabpanel" className="space-y-6 pt-4">
              {tab === "info" ? (
                <>
                  {/* Properties */}
                  <section className={card}>
                    <CardHeader
                      title="Properties"
                      action={
                        <DialogButton title="New property" ariaLabel="Add property" className={iconButton} label={<Plus size={22} />}>
                          <PropertyForm action={addProperty.bind(null, id)} />
                        </DialogButton>
                      }
                    />
                    {properties.length === 0 && requestProps.length === 0 ? (
                      <p className={cn("border-t border-[#dadfe2] px-4 py-4 text-sm", soft)}>No properties yet.</p>
                    ) : null}
                    {properties.map((p) => {
                      const address = [p.address_line, p.street_2, p.city, p.county, p.postcode].filter(Boolean).join(", ");
                      const dates = savedDates[p.id];
                      return (
                        <div key={p.id} className="border-t border-[#dadfe2]">
                          <div className="flex items-center justify-between gap-3 py-2 pl-4 pr-4">
                            <h5 className={cn("min-w-0 text-sm font-bold", ink)}>
                              {p.name ? <span className="mr-1.5">{p.name} ·</span> : null}
                              {address}
                              {p.country && p.country !== "United Kingdom" ? `, ${p.country}` : ""}
                              {p.is_primary ? (
                                <span className="ml-2 rounded-full bg-[#e7f0e5] px-2 py-0.5 text-[11px] font-semibold text-[#1a430f]">Primary</span>
                              ) : null}
                              {p.is_billing ? (
                                <span className="ml-1.5 rounded-full bg-[#e5eefa] px-2 py-0.5 text-[11px] font-semibold text-[#173d7a]">Billing</span>
                              ) : null}
                            </h5>
                            <div className="flex shrink-0 items-center gap-2">
                              {directions(mapAddress(p.address_line, p.city, p.postcode))}
                              <PropertyExtrasButton
                                clientId={id}
                                propertyId={p.id}
                                address={address}
                                className={ghostButton}
                              />
                              <DialogButton title="Edit property" ariaLabel="Edit property" className={ghostButton} label={<Pencil size={19} />}>
                                <PropertyForm
                                  action={updateProperty.bind(null, id, p.id)}
                                  defaults={p}
                                  deleteAction={deleteProperty.bind(null, id, p.id)}
                                />
                              </DialogButton>
                            </div>
                          </div>
                          <dl className="grid grid-cols-1 gap-x-4 px-4 pb-3 md:grid-cols-2">
                            {(
                              [
                                ...(dates
                                  ? [
                                      ["Moving date", dates.moveDate ? fmtLong(dates.moveDate) : "—"],
                                      ["Requested on", fmtLong(dates.requestedOn)],
                                    ]
                                  : []),
                                ["Added on", fmtLong(p.created_at)],
                              ] as [string, string][]
                            ).map(([k, v]) => (
                              <div key={k} className="grid grid-cols-[138px_1fr] gap-2 py-2 text-sm">
                                <dt className={soft}>{k}</dt>
                                <dd className={text}>{v}</dd>
                              </div>
                            ))}
                            {p.instructions ? (
                              <div className="grid grid-cols-[138px_1fr] gap-2 py-2 text-sm">
                                <dt className={soft}>{p.label === "Other" || p.label === "Billing" ? "Address details" : `${p.label} Address Details`}</dt>
                                <dd className={cn("whitespace-pre-wrap", text)}>{p.instructions}</dd>
                              </div>
                            ) : null}
                            {p.tax_rate ? (
                              <div className="grid grid-cols-[138px_1fr] gap-2 py-2 text-sm">
                                <dt className={soft}>Tax rate</dt>
                                <dd className={text}>{p.tax_rate}</dd>
                              </div>
                            ) : null}
                            {(p.fields ?? []).map((f) => (
                              <div key={`f-${f.name}`} className="grid grid-cols-[138px_1fr] gap-2 py-2 text-sm">
                                <dt className={soft}>{f.name}</dt>
                                <dd className={cn("whitespace-pre-wrap", text)}>
                                  {formatCustomValue({ field_type: f.type as CustomFieldType, unit: f.unit ?? "" }, f.value) || "—"}
                                </dd>
                              </div>
                            ))}
                            {(p.contacts ?? []).map((c, i) => (
                              <div key={`c-${i}`} className="grid grid-cols-[138px_1fr] gap-2 py-2 text-sm">
                                <dt className={soft}>{i === 0 ? "Property contacts" : ""}</dt>
                                <dd className={text}>
                                  <span className="font-semibold">
                                    {[c.title && c.title !== "No title" ? c.title : "", c.first_name, c.last_name]
                                      .filter(Boolean)
                                      .join(" ")}
                                  </span>
                                  {c.role ? ` · ${c.role}` : ""}
                                  {c.is_billing ? " · Billing contact" : ""}
                                  {c.phone || c.email ? (
                                    <span className={cn("block", soft)}>{[c.phone, c.email].filter(Boolean).join(" · ")}</span>
                                  ) : null}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      );
                    })}
                    {requestProps.map((r) => {
                      const kindLabel = `${r.kind === "pickup" ? "Collection" : "Delivery"}${r.position > 0 ? ` ${r.position + 1}` : ""}`;
                      const dates: [string, string][] = [
                        ["Moving date", r.moveDate ? fmtLong(r.moveDate) : "—"],
                        ["Requested on", fmtLong(r.requestedOn)],
                      ];
                      const details: [string, string][] = [
                        ["Floor", r.floor || "—"],
                        ["Lift", r.hasLift ? "Yes" : "No"],
                        ["Parking", r.parking || "—"],
                        ["Bedrooms", String(r.bedrooms)],
                      ];
                      return (
                        <div key={r.key} className="border-t border-[#dadfe2]">
                          <div className="flex items-center justify-between gap-3 py-2 pl-4 pr-4">
                            <h5 className={cn("min-w-0 text-sm font-bold", ink)}>
                              {[r.address, r.postcode].filter(Boolean).join(", ")}
                              <span
                                className={cn(
                                  "ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                  r.kind === "pickup" ? "bg-[#fdf3dc] text-[#5c4300]" : "bg-[#e5eefa] text-[#173d7a]",
                                )}
                              >
                                {kindLabel}
                              </span>
                            </h5>
                            <div className="flex shrink-0 items-center gap-2">
                              {directions(mapAddress(r.address, "", r.postcode))}
                              <DialogButton title="Save as property" ariaLabel="Save as property" className={ghostButton} label={<Pencil size={19} />}>
                                <PropertyForm
                                  action={addProperty.bind(null, id)}
                                  defaults={{
                                    id: "",
                                    label: r.kind === "pickup" ? "Collection" : "Delivery",
                                    address_line: r.address,
                                    street_2: "",
                                    city: "",
                                    county: "",
                                    postcode: r.postcode,
                                    country: "United Kingdom",
                                    tax_rate: null,
                                    instructions: details.map(([k, v]) => `${k}: ${v}`).join(" · "),
                                    is_primary: properties.length === 0,
                                    is_billing: false,
                                    latitude: null,
                                    longitude: null,
                                    created_at: "",
                                  }}
                                />
                              </DialogButton>
                            </div>
                          </div>
                          <dl className="grid grid-cols-2 gap-x-4 px-4 pb-3 md:grid-cols-3">
                            {[...dates, ...details].map(([k, v]) => (
                              <div key={k} className="py-1.5 text-sm">
                                <dt className={soft}>{k}</dt>
                                <dd className={text}>{v}</dd>
                              </div>
                            ))}
                          </dl>
                          <p className={cn("px-4 pb-3 text-xs", soft)}>
                            From{" "}
                            <Link href={`/solicitacoes/${r.requestId}`} className="font-semibold text-[#388523] hover:underline">
                              Request {shortRef(r.requestNumber)}
                            </Link>
                          </p>
                        </div>
                      );
                    })}
                  </section>

                  {/* Contacts */}
                  {contacts.length === 0 ? (
                    <Banner
                      icon={<Contact size={22} />}
                      title="Contacts"
                      body="Add contacts to keep track of everyone you communicate with"
                      action={
                        <DialogButton
                          title="Add contact"
                          label="Add Contact"
                          className="shrink-0 text-sm font-semibold text-[#388523] underline underline-offset-4"
                        >
                          <ContactForm action={addContact.bind(null, id)} />
                        </DialogButton>
                      }
                    />
                  ) : (
                    <section className={card}>
                      <CardHeader
                        title="Contacts"
                        action={
                          <DialogButton title="Add contact" ariaLabel="Add contact" className={iconButton} label={<Plus size={22} />}>
                            <ContactForm action={addContact.bind(null, id)} />
                          </DialogButton>
                        }
                      />
                      {contacts.map((ct) => (
                        <div key={ct.id} className="flex items-center justify-between gap-3 border-t border-[#dadfe2] px-4 py-3">
                          <div className="min-w-0 text-sm">
                            <p className={cn("font-bold", ink)}>
                              {ct.name}
                              {ct.role ? <span className={cn("ml-2 font-normal", soft)}>{ct.role}</span> : null}
                            </p>
                            <p className={cn("[overflow-wrap:anywhere]", text)}>{[ct.phone, ct.email].filter(Boolean).join(" · ")}</p>
                          </div>
                          <form action={deleteContact.bind(null, id, ct.id)}>
                            <button type="submit" aria-label={`Remove contact ${ct.name}`} className={ghostButton}>
                              <Trash2 size={17} />
                            </button>
                          </form>
                        </div>
                      ))}
                    </section>
                  )}

                  {/* Work overview */}
                  <section className={card}>
                    <CardHeader
                      title="Work overview"
                      action={<MenuButton ariaLabel="Add a new work item" className={iconButton} label={<Plus size={22} />} items={createItems} />}
                    />
                    <div className="flex flex-wrap gap-2 px-4 pb-4">
                      <ChipSelect
                        label="Status"
                        value={scope === "all" ? "All" : "Active"}
                        active
                        options={[
                          { label: "Active", href: href({ scope: undefined }), selected: scope === "active" },
                          { label: "All", href: href({ scope: "all" }), selected: scope === "all" },
                        ]}
                      />
                      <KindChips selected={typeKey} hrefFor={(k) => href({ type: k })} />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-sm">
                        <thead>
                          <tr className="border-y border-[#dadfe2]">
                            <th className={cn(th, "w-1/4")}>Item</th>
                            <th className={cn(th, "w-1/4")}>Date</th>
                            <th className={cn(th, "w-1/4")}>Status</th>
                            <th className={cn(th, "w-1/4 text-right")}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {work.items.map((w) => {
                            const I = KIND_ICON[w.kind];
                            return (
                              <ClickableRow key={w.kind + w.id} href={`${KIND_HREF[w.kind]}/${w.id}`} className="border-[#dadfe2]">
                                <td className={td}>
                                  <div className="flex items-start gap-2">
                                    <I.icon size={22} className={cn("mt-0.5 shrink-0", I.tone)} />
                                    <div className="min-w-0">
                                      <Link href={`${KIND_HREF[w.kind]}/${w.id}`} className={cn("font-bold hover:underline", text)}>
                                        {KIND_WORD[w.kind]} {shortRef(w.ref)}
                                      </Link>
                                      {w.detail ? <p className={cn("line-clamp-1", soft)}>{w.detail}</p> : null}
                                    </div>
                                  </div>
                                </td>
                                <td className={td}>
                                  <p className={soft}>{w.dateLabel}</p>
                                  <p className={text}>{fmtLong(w.date)}</p>
                                </td>
                                <td className={td}>
                                  <StatusPill status={w.status} label={w.statusLabel} />
                                </td>
                                <td className={cn(td, "text-right")}>
                                  {w.total !== null ? <p className={soft}>Total {formatGBP(w.total)}</p> : null}
                                  {w.balance !== null ? <p className={text}>Balance {formatGBP(w.balance)}</p> : null}
                                </td>
                              </ClickableRow>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {work.items.length === 0 ? (
                      <p className={cn("px-4 py-5 text-sm", soft)}>
                        {scope === "active" ? "No active work for this client." : "No work for this client yet."}
                      </p>
                    ) : null}
                  </section>

                  {/* Billing */}
                  <section className={card}>
                    <CardHeader
                      title="Billing"
                      id="client-billing"
                      action={
                        <MenuButton
                          ariaLabel="Add billing item"
                          className={iconButton}
                          label={<Plus size={22} />}
                          items={[
                            { label: "Collect payment", icon: <Wallet size={18} />, href: `/pagamentos/novo?clientId=${id}` },
                            { label: "Invoice", icon: <ReceiptText size={18} className="text-[#2b5bb5]" />, href: `/faturas/novo?clientId=${id}` },
                          ]}
                        />
                      }
                    />
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-sm">
                        <thead>
                          <tr className="border-y border-[#dadfe2]">
                            <th className={cn(th, "w-1/4")}>Item</th>
                            <th className={cn(th, "w-1/4")}>Applied to</th>
                            <th className={cn(th, "w-1/4")}>Date</th>
                            <th className={cn(th, "w-1/4 text-right")}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {billing.map((b) => (
                            <ClickableRow key={b.kind + b.id} href={b.href} className="border-[#dadfe2]">
                              <td className={td}>
                                <Link href={b.href} className={cn("inline-flex items-center gap-2 font-bold hover:underline", text)}>
                                  {b.kind === "invoice" ? (
                                    <ReceiptText size={20} className="text-[#2b5bb5]" />
                                  ) : (
                                    <Wallet size={20} className="text-[#388523]" />
                                  )}
                                  {b.label}
                                </Link>
                              </td>
                              <td className={cn(td, text)}>{b.appliedTo}</td>
                              <td className={cn(td, text)}>{fmtNum(b.date)}</td>
                              <td className={cn(td, "text-right", text)}>
                                {b.amount < 0 ? `-${formatGBP(-b.amount)}` : formatGBP(b.amount)}
                              </td>
                            </ClickableRow>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-[#dadfe2]">
                            <td colSpan={4} className="px-4 py-3">
                              <div className={cn("flex justify-between text-sm font-bold", text)}>
                                <span>Current balance</span>
                                <span>{formatGBP(financials.balancePence)}</span>
                              </div>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    {billing.length === 0 ? (
                      <p className={cn("border-t border-[#dadfe2] px-4 py-4 text-sm", soft)}>
                        Bill this client to see billing history here.
                      </p>
                    ) : null}
                  </section>

                  <Banner
                    icon={<CreditCard size={22} />}
                    title="Payment methods"
                    body="Once a payment method is requested or added it can be used to automate payment collection"
                  />

                  {/* Client schedule */}
                  <section className={card}>
                    <CardHeader
                      title="Client schedule"
                      action={
                        <MenuButton
                          ariaLabel="Add scheduled item"
                          className={iconButton}
                          label={<Plus size={22} />}
                          items={[
                            { label: "Request", icon: <Inbox size={18} className="text-[#b25d0a]" />, href: "/solicitacoes/novo" },
                            {
                              label: "Appointment",
                              icon: <CalendarDays size={18} className="text-[#6a4fb5]" />,
                              dialog: { title: "New appointment", content: <AppointmentForm action={addAppointment.bind(null, id)} /> },
                            },
                          ]}
                        />
                      }
                    />
                    <div className="flex flex-wrap gap-2 px-4 pb-4">
                      <ChipSelect
                        label="Status"
                        value={sstatus ? { scheduled: "Upcoming", overdue: "Overdue", done: "Completed", cancelled: "Cancelled" }[sstatus] : "All"}
                        active
                        options={(
                          [
                            [null, "All"],
                            ["scheduled", "Upcoming"],
                            ["overdue", "Overdue"],
                            ["done", "Completed"],
                            ["cancelled", "Cancelled"],
                          ] as const
                        ).map(([v, l]) => ({ label: l, href: href({ sstatus: v ?? undefined }), selected: sstatus === v }))}
                      />
                      <KindChips selected={stype} hrefFor={(k) => href({ stype: k })} />
                    </div>
                    {(() => {
                      const rows = schedule.filter((r) => (!stype || r.doc === stype) && (!sstatus || r.status === sstatus));
                      if (rows.length === 0)
                        return <p className={cn("border-t border-[#dadfe2] px-4 py-4 text-sm", soft)}>{stype || sstatus ? "Nothing scheduled matches this filter." : "Nothing scheduled for this client."}</p>;
                      return (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[640px] text-sm">
                            <thead>
                              <tr className="border-y border-[#dadfe2]">
                                <th className={cn(th, "w-[25%]")}>Schedule</th>
                                <th className={cn(th, "w-[42%]")}>Title</th>
                                <th className={cn(th, "w-[25%]")}>Assigned</th>
                                <th className={cn(th, "w-[8%]")} aria-label="Actions" />
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map((r) => {
                                const I = SCHEDULE_ICON[r.kind];
                                const statusText =
                                  r.status === "done" ? "Completed" : r.status === "overdue" ? "Overdue" : r.status === "cancelled" ? "Cancelled" : "Upcoming";
                                const cells = (
                                  <>
                                    <td className={td}>
                                      <div className="flex items-center gap-2">
                                        <I.icon size={22} className={cn("shrink-0", I.tone)} />
                                        <div>
                                          <p className={cn("font-bold", text)}>
                                            {r.date ? fmtNum(r.date) : "Unscheduled"}
                                            {r.time ? `, ${fmtTime(r.time)}` : ""}
                                          </p>
                                          <p className={r.status === "overdue" ? "text-[#b3261e]" : soft}>{statusText}</p>
                                        </div>
                                      </div>
                                    </td>
                                    <td className={td}>
                                      <p className={text}>{r.title}</p>
                                      {r.subtitle ? <p className={cn("line-clamp-1", soft)}>{r.subtitle}</p> : null}
                                    </td>
                                    <td className={td}>
                                      {r.assigned.length ? (
                                        <div className="flex items-center gap-2">
                                          <div className="flex -space-x-1.5">
                                            {r.assigned.slice(0, 4).map((n) => (
                                              <span
                                                key={n}
                                                title={n}
                                                className="grid h-6 w-6 place-items-center rounded-full border border-white bg-[#233d48] text-[10px] font-bold text-white"
                                              >
                                                {initials(n)}
                                              </span>
                                            ))}
                                          </div>
                                          {r.assigned.length === 1 ? <span className={text}>{r.assigned[0]}</span> : null}
                                        </div>
                                      ) : (
                                        <span className={soft}>—</span>
                                      )}
                                    </td>
                                    <td className={cn(td, "text-right")}>
                                      {r.source === "appointment" ? (
                                        <ActionMenu
                                          actions={
                                            r.status === "done"
                                              ? [{ label: "Mark as incomplete", action: setAppointmentStatus.bind(null, id, r.id, "scheduled") }]
                                              : [
                                                  { label: "Mark as complete", action: setAppointmentStatus.bind(null, id, r.id, "done") },
                                                  { label: "Cancel", action: setAppointmentStatus.bind(null, id, r.id, "cancelled") },
                                                ]
                                          }
                                        />
                                      ) : null}
                                    </td>
                                  </>
                                );
                                const rowCls = r.status === "done" ? "bg-[#eef1f2]" : "";
                                return r.href ? (
                                  <ClickableRow key={r.source + r.id} href={r.href} className={cn("border-[#dadfe2]", rowCls)}>
                                    {cells}
                                  </ClickableRow>
                                ) : (
                                  <tr key={r.source + r.id} className={cn("border-b border-[#dadfe2] last:border-0", rowCls)}>
                                    {cells}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </section>

                  {/* Recent pricing */}
                  {pricing.length ? (
                    <section className={card}>
                      <div className="px-4 py-4">
                        <h3 className={h3}>Recent pricing</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                          <thead>
                            <tr className="border-y border-[#dadfe2]">
                              <th className={cn(th, "w-1/3")}>Line item</th>
                              <th className={cn(th, "w-1/3")}>Quoted</th>
                              <th className={cn(th, "w-1/3")}>Job</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pricing.map((p) => (
                              <tr key={p.name} className="border-b border-[#dadfe2] last:border-0">
                                <td className={cn(td, "font-bold", text)}>{p.name}</td>
                                {(
                                  [
                                    [p.quoted, p.quotedOn],
                                    [p.job, p.jobOn],
                                  ] as const
                                ).map(([v, d], i) => (
                                  <td key={i} className={td}>
                                    {v !== null && d ? (
                                      <>
                                        <p className={text}>{formatGBP(v)}</p>
                                        <p className={soft}>{fmtLong(d)}</p>
                                      </>
                                    ) : (
                                      <span className={soft}>—</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ) : null}
                </>
              ) : null}

              {tab === "communication" ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <KindChips selected={typeKey} hrefFor={(k) => href({ type: k })} />
                  </div>
                  <CommunicationList
                    companyName={companyName}
                    emptyText={typeKey ? `No ${KIND_WORD[typeKey].toLowerCase()} communications with this client.` : undefined}
                    rows={comms.map((m): CommRow => {
                      const isEmail = m.channel === "email";
                      const address = isEmail ? c.email : c.phone_mobile || c.phone;
                      const doc = m.invoice_id ? "Invoice" : m.quote_id ? "Quote" : m.job_id ? "Job" : null;
                      return {
                        id: m.id,
                        channel: m.channel,
                        to: `${c.first_name} ${c.last_name}, ${address}`,
                        toAddress: address,
                        date: fmtShort(m.sent_at ?? m.created_at),
                        sentOn: fmtStamp(m.sent_at ?? m.created_at),
                        subject: m.subject,
                        // Drop the email header line (company name) so the text starts at the message.
                        text: htmlToText(m.body).replace(new RegExp(`^${companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`), ""),
                        status: m.status,
                        dialogTitle:
                          m.status === "logged"
                            ? "Message logged"
                            : doc
                              ? `${doc} ${isEmail ? "email" : "text"} sent`
                              : isEmail
                                ? "Email sent"
                                : "Text message sent",
                        link: m.invoice_id
                          ? { href: `/faturas/${m.invoice_id}`, label: "View invoice" }
                          : m.quote_id
                            ? { href: `/cotacoes/${m.quote_id}`, label: "View quote" }
                            : m.job_id
                              ? { href: `/servicos/${m.job_id}`, label: "View job" }
                              : m.request_id
                                ? { href: `/solicitacoes/${m.request_id}`, label: "View request" }
                                : null,
                      };
                    })}
                  />
                </>
              ) : null}

              {tab === "media" ? (
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h3 className={cn("flex items-baseline gap-2", h3)}>
                      All files <span className={cn("text-sm font-normal", soft)}>({files.total} results)</span>
                    </h3>
                    <DialogButton title="Upload file" ariaLabel="Upload file" className={iconButton} label={<Upload size={20} />}>
                      <FileUploadForm action={uploadClientFile.bind(null, id)} />
                    </DialogButton>
                  </div>
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <form method="get" action={base} className="relative w-full sm:w-[260px]">
                      {Object.entries(sp)
                        .filter(([k, v]) => v && k !== "q" && k !== "page")
                        .map(([k, v]) => (
                          <input key={k} type="hidden" name={k} value={v} />
                        ))}
                      <Search size={20} className={cn("pointer-events-none absolute left-4 top-1/2 -translate-y-1/2", soft)} />
                      <input
                        type="search"
                        name="q"
                        defaultValue={fq}
                        placeholder="Search files"
                        aria-label="Search files"
                        className="h-12 w-full rounded-lg border border-[#dadfe2] bg-white pl-12 pr-3 text-sm text-[#032b3a] outline-none placeholder:text-[#49646f] focus:border-[#388523]"
                      />
                    </form>
                    <ChipMulti
                      label="Source"
                      heading="Select sources"
                      allHref={href({ src: "client,request", page: undefined })}
                      clearHref={href({ src: undefined, page: undefined })}
                      options={[
                        { value: "client", label: "Client", icon: <UserRound size={20} className={text} /> },
                        { value: "request", label: "Requests", icon: <Inbox size={20} className="text-[#b25d0a]" /> },
                      ].map((o) => ({
                        ...o,
                        selected: (fsrc as string[]).includes(o.value),
                        href: href({ src: toggle(fsrc, o.value), page: undefined }),
                      }))}
                    />
                    <ChipMulti
                      label="File type"
                      heading="Select file types"
                      allHref={href({ ftype: "images,documents", page: undefined })}
                      clearHref={href({ ftype: undefined, page: undefined })}
                      options={[
                        { value: "images", label: "Images" },
                        { value: "documents", label: "Documents" },
                      ].map((o) => ({
                        ...o,
                        selected: (fkinds as string[]).includes(o.value),
                        href: href({ ftype: toggle(fkinds, o.value), page: undefined }),
                      }))}
                    />
                    <ChipSelect
                      label="Date"
                      value={fdate === "7" ? "Last 7 days" : fdate === "30" ? "Last 30 days" : fdate === "365" ? "Last 12 months" : "All"}
                      active
                      options={(
                        [
                          [null, "All"],
                          ["7", "Last 7 days"],
                          ["30", "Last 30 days"],
                          ["365", "Last 12 months"],
                        ] as const
                      ).map(([v, l]) => ({ label: l, href: href({ date: v ?? undefined, page: undefined }), selected: fdate === v }))}
                    />
                  </div>

                  {files.files.length === 0 ? (
                    <div className={cn("rounded-lg border-2 border-dashed border-[#dadfe2] px-4 py-12 text-center text-sm", soft)}>
                      {fq || fsrc.length || fkinds.length || fdate ? "No files match these filters." : "No files for this client yet."}
                    </div>
                  ) : (
                    <MediaGallery
                      clientName={`${c.first_name} ${c.last_name}`}
                      files={files.files.map(
                        (f): MediaFile => ({
                          id: f.id,
                          name: f.file_name,
                          url: f.url,
                          isImage: f.mime_type.startsWith("image/"),
                          day: fmtNum(f.created_at),
                          added: `${fmtNum(f.created_at)}, ${fmtStamp(f.created_at).split(", ").pop()}`,
                          source:
                            f.source === "request"
                              ? { label: `Request ${shortRef(f.source_ref ?? "")}`, href: `/solicitacoes/${f.source_id}` }
                              : { label: "Client", href: null },
                          remove: f.source === "manual" ? deleteClientFile.bind(null, id, f.id) : null,
                        }),
                      )}
                    />
                  )}

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#dadfe2] px-4 py-2">
                    <p className={cn("text-sm", text)}>
                      Showing {files.total === 0 ? 0 : (filePage - 1) * perPage + 1} - {Math.min(filePage * perPage, files.total)} of{" "}
                      {files.total} items
                    </p>
                    <div className="flex items-center gap-3">
                      <LinkSelect
                        ariaLabel={`Items per page, currently ${perPage}`}
                        value={String(perPage)}
                        options={["50", "75", "100"].map((v) => ({ value: v, href: href({ per: v === "50" ? undefined : v, page: undefined }) }))}
                      />
                      <span className={cn("text-sm", text)}>per page</span>
                      {(
                        [
                          ["Previous page", filePage > 1, filePage - 1, ChevronLeft],
                          ["Next page", filePage * perPage < files.total, filePage + 1, ChevronRight],
                        ] as const
                      ).map(([label, enabled, target, Icon]) =>
                        enabled ? (
                          <Link
                            key={label}
                            href={href({ page: target === 1 ? undefined : String(target) })}
                            scroll={false}
                            aria-label={label}
                            className="grid h-10 w-10 place-items-center rounded-lg border border-[#dadfe2] bg-white text-[#233d48] hover:bg-[#f4f6f6]"
                          >
                            <Icon size={20} />
                          </Link>
                        ) : (
                          <span
                            key={label}
                            aria-label={label}
                            aria-disabled
                            className="grid h-10 w-10 place-items-center rounded-lg border border-[#ededed] bg-[#ededed] text-[#949494]"
                          >
                            <Icon size={20} />
                          </span>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>

        {/* ---------------------------------------------------------- panel */}
        <aside className="space-y-4 border-t border-[#dadfe2] px-5 py-6 sm:px-8 xl:border-l xl:border-t-0">
          <article className={cn(card, "space-y-4 p-4")}>
            <p className={cn("text-base font-bold", ink)}>Overview</p>
            <div>
              <p className={cn("text-2xl font-bold", ink)}>{formatGBP(financials.lifetimePence)}</p>
              <p className={cn("text-xs", soft)}>Lifetime value</p>
            </div>
            <div>
              <Link href={`${base}#client-billing`} aria-label="Go to billing table" className={cn("text-2xl font-bold hover:underline", ink)}>
                {formatGBP(financials.balancePence)}
              </Link>
              <p className={cn("text-xs", soft)}>Current balance</p>
            </div>
          </article>

          <TagsCard
            addTag={addTag.bind(null, id)}
            tags={tags.map((t) => ({ ...t, remove: removeTag.bind(null, id, t.id) }))}
          />

          <section className={card}>
            <div className="flex items-start justify-between gap-2 p-4 pb-2">
              <div>
                <h3 className={h3}>Last communication</h3>
                {lastComm ? <p className={cn("text-xs", soft)}>{fmtStamp(lastComm.sent_at ?? lastComm.created_at)}</p> : null}
              </div>
              <Link href={`${base}?tab=communication`} aria-label="View all communications for this client" className={ghostButton}>
                <ChevronRight size={22} />
              </Link>
            </div>
            <div className="px-4 pb-4 text-sm">
              {lastComm ? (
                <p className={text}>
                  <span className="line-clamp-2">{lastComm.subject || htmlToText(lastComm.body)}</span>
                  <Link href={`${base}?tab=communication`} className="font-semibold text-[#388523] hover:underline">
                    Read more…
                  </Link>
                </p>
              ) : (
                <p className={soft}>No communications yet.</p>
              )}
            </div>
          </section>

          {referrals.length ? (
            <section className={card}>
              <div className="p-4 pb-2">
                <h3 className={h3}>Referrals</h3>
              </div>
              <ul className="space-y-2 px-4 pb-4">
                {referrals.map((r) => (
                  <li key={r.id} className="rounded-lg bg-[#f9f8f6] p-3 text-sm">
                    <p className={cn("font-bold", ink)}>{r.name}</p>
                    <p className={cn("[overflow-wrap:anywhere]", text)}>{r.contact}</p>
                    {r.note ? <p className={cn("mt-1 whitespace-pre-wrap", soft)}>{r.note}</p> : null}
                    <p className={cn("mt-1 text-[11px]", soft)}>{fmtLong(r.created_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <NotesCard
            addNote={addNote.bind(null, id)}
            notes={notes.map((n) => ({
              id: n.id,
              author: n.author,
              content: n.content,
              date: fmtLong(n.created_at),
              remove: deleteNote.bind(null, id, n.id),
            }))}
          />
        </aside>
      </div>
    </div>
  );
}
