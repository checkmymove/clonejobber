import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { AppAccessCard } from "@/components/team/app-access-card";
import { MemberForm } from "@/components/team/member-form";
import { PhotoPicker } from "@/components/team/photo-picker";
import { canManageAccess } from "@/lib/auth/access";
import { requireManager } from "@/lib/auth/member";
import { COMPANY_SLUG } from "@/lib/company";
import { isUuid } from "@/lib/funnel/validation";
import { getMemberPhotos, locationReady } from "@/lib/location/ready";
import { getAppLogins } from "@/lib/team/access";
import { getTeamMember } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

export default async function MembroPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const member = await getTeamMember(COMPANY_SLUG, id);
  if (!member) notFound();
  const [actor, logins, photos, photosReady] = await Promise.all([
    requireManager(), getAppLogins([member.id]), getMemberPhotos(COMPANY_SLUG), locationReady(),
  ]);
  const canManage = canManageAccess(actor.rank, member.role);
  const editPhoto = photosReady && (canManage || actor.memberId === member.id);
  return (
    <div>
      <PageHeader
        title={member.name}
        subtitle="Manage team"
        action={
          <Link
            href="/equipa"
            className="inline-flex h-10 items-center rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink hover:bg-cream"
          >
            ← Team
          </Link>
        }
      />
      {editPhoto ? (
        <Card className="mb-4 p-5">
          <PhotoPicker memberId={member.id} name={member.name} photo={photos[member.id] ?? null} />
        </Card>
      ) : null}
      <MemberForm photo={photos[member.id]} member={member} canManage={canManage} canMakeAdmin={actor.rank === "owner"} />
      <AppAccessCard
        memberId={member.id}
        name={member.name}
        phone={member.phone}
        login={logins.get(member.id) ?? null}
        canManage={canManage}
        admin={member.role !== "user"}
        active={member.active}
      />
    </div>
  );
}
