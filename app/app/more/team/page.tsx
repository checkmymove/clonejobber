import Link from "next/link";
import { Phone } from "lucide-react";
import { outlineButton } from "@/components/app/styles";
import { PageTitle } from "@/components/app/ui";
import { Avatar } from "@/components/team/team-ui";
import { appRoleFor } from "@/lib/auth/access";
import { requireManager } from "@/lib/auth/member";
import { listTeam } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

export default async function AppTeam() {
  const member = await requireManager();
  const team = await listTeam(member.companySlug);
  return (
    <>
      <PageTitle title="Manage team" back="/app/more" />
      <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4">
        {team.map((m) => (
          <li key={m.id} className="flex min-h-16 items-center gap-3 py-2">
            <Avatar id={m.id} name={m.name} size={36} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-ink">{m.name}</p>
              <p className="truncate text-sm text-ink-soft">{appRoleFor(m.role ?? "user") === "admin" ? "Admin" : "Team member"}{m.email ? ` · ${m.email}` : ""}</p>
            </div>
            {m.phone ? (
              <a href={`tel:${m.phone.replace(/[^+\d]/g, "")}`} aria-label={`Call ${m.name}`} className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white">
                <Phone size={18} />
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      {member.desktop ? <Link href="/equipa" className={`${outlineButton} mt-3`}>Edit team on the desktop</Link> : (
        <p className="mt-3 text-sm text-ink-soft">The owner adds people and changes access on the desktop.</p>
      )}
    </>
  );
}
