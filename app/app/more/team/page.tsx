import Link from "next/link";
import { Phone } from "lucide-react";
import { outlineButton } from "@/components/app/styles";
import { PageTitle } from "@/components/app/ui";
import { Avatar } from "@/components/team/team-ui";
import { InviteLink } from "@/components/team/invite-link";
import { canManageAccess } from "@/lib/auth/access";
import { requireManager } from "@/lib/auth/member";
import { getMemberPhotos } from "@/lib/location/ready";
import { getAppLogins } from "@/lib/team/access";
import { ROLE_LABEL } from "@/lib/team/member";
import { listTeam } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

export default async function AppTeam() {
  const member = await requireManager();
  const team = await listTeam(member.companySlug);
  const logins = await getAppLogins(team.map((m) => m.id));
  const photos = await getMemberPhotos(member.companySlug);
  return (
    <>
      <PageTitle title="Manage team" back="/app/more" />
      <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4">
        {team.map((m) => (
          <li key={m.id} className="py-3">
            <div className="flex min-h-11 items-center gap-3">
            <Avatar id={m.id} name={m.name} photo={photos[m.id]} size={36} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-ink">{m.name}</p>
              <p className="truncate text-sm text-ink-soft">{ROLE_LABEL[m.role ?? "user"]} · {logins.get(m.id) ?? "No login yet"}</p>
            </div>
            {m.phone ? (
              <a href={`tel:${m.phone.replace(/[^+\d]/g, "")}`} aria-label={`Call ${m.name}`} className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white">
                <Phone size={18} />
              </a>
            ) : null}
            </div>
            {canManageAccess(member.rank, m.role ?? "user") ? (
              <div className="mt-2">
                <InviteLink key={logins.get(m.id) ?? "none"} memberId={m.id} name={m.name} phone={m.phone ?? ""} hasLogin={logins.has(m.id)} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Link href="/equipa" className={`${outlineButton} mt-3`}>Add or edit people on the desktop</Link>
    </>
  );
}
