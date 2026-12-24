import Link from "next/link";
import { Banknote, Briefcase, Building2, ChevronRight, CircleUserRound, FileText, Inbox, Map as MapIcon, MapPin, Receipt, ReceiptText, Users } from "lucide-react";
import { PhotoPicker } from "@/components/team/photo-picker";
import { signOut } from "@/lib/auth/actions";
import { requireMember } from "@/lib/auth/member";
import { getMemberPhotos, locationReady } from "@/lib/location/ready";
import { ROLE_LABEL } from "@/lib/team/member";

export const dynamic = "force-dynamic";

const RECORDS = [
  { kind: "clients", label: "Clients", icon: CircleUserRound },
  { kind: "requests", label: "Requests", icon: Inbox },
  { kind: "quotes", label: "Quotes", icon: FileText },
  { kind: "jobs", label: "Jobs", icon: Briefcase },
  { kind: "invoices", label: "Invoices", icon: ReceiptText },
  { kind: "payments", label: "Payments", icon: Banknote },
  { kind: "expenses", label: "Expenses", icon: Receipt },
];

export default async function AppMore() {
  const member = await requireMember();
  const ready = await locationReady();
  const photos = member.memberId ? await getMemberPhotos(member.companySlug) : {};
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">More</h1>
      <div className="mt-4 rounded-2xl border border-line bg-card p-4">
        {ready && member.memberId ? (
          <div className="mb-3">
            <PhotoPicker memberId={member.memberId} name={member.name} photo={photos[member.memberId] ?? null} />
          </div>
        ) : null}
        <p className="text-[15px] font-extrabold text-ink">{member.name}</p>
        <p className="text-sm text-ink-soft">{member.email}</p>
        <p className="mt-1 text-sm text-ink-soft">
          {ROLE_LABEL[member.rank]} · {member.companyName}
        </p>
      </div>
      {ready && member.memberId ? (
        <Link href="/app/more/location" className="mt-3 flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-card px-4 text-sm font-bold text-ink">
          <MapPin size={18} className="text-accent" aria-hidden /> <span className="flex-1">Location sharing</span>
          <ChevronRight size={16} className="text-ink-mute" aria-hidden />
        </Link>
      ) : null}
      {member.role === "admin" ? (
        <>
        <nav aria-label="Records" className="mt-3 divide-y divide-line rounded-2xl border border-line bg-card px-4">
          {RECORDS.map(({ kind, label, icon: Icon }) => (
            <Link key={kind} href={`/app/search?kind=${kind}`} className="flex min-h-14 items-center gap-3 text-sm font-bold text-ink">
              <Icon size={18} className="text-accent" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Business" className="mt-3 divide-y divide-line rounded-2xl border border-line bg-card px-4">
          <Link href="/app/more/map" className="flex min-h-14 items-center gap-3 text-sm font-bold text-ink">
            <MapIcon size={18} className="text-accent" aria-hidden /> Live map
          </Link>
          <Link href="/app/more/team" className="flex min-h-14 items-center gap-3 text-sm font-bold text-ink">
            <Users size={18} className="text-accent" aria-hidden /> Manage team
          </Link>
          <Link href="/app/more/company" className="flex min-h-14 items-center gap-3 text-sm font-bold text-ink">
            <Building2 size={18} className="text-accent" aria-hidden /> Company details
          </Link>
        </nav>
        </>
      ) : null}
      {member.desktop ? (
        <Link href="/" className="mt-3 block rounded-2xl border border-line bg-card p-4 text-sm font-bold text-ink">
          Open the desktop dashboard
          <span className="block font-normal text-ink-soft">Products & services, reports and settings</span>
        </Link>
      ) : null}
      <form action={signOut} className="mt-3">
        <button type="submit" className="w-full rounded-2xl border border-line bg-card p-4 text-left text-sm font-bold text-rose-700">
          Log out
        </button>
      </form>
    </>
  );
}
