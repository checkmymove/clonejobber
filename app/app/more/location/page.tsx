import { redirect } from "next/navigation";
import { ShareButton, TrackerSetup } from "@/components/app/location-share";
import { Box, PageTitle } from "@/components/app/ui";
import { requireMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { locationReady } from "@/lib/location/ready";
import { SHARE_HOURS, ensureShare, getShare } from "@/lib/location/share";

export const dynamic = "force-dynamic";

export default async function AppLocation() {
  const member = await requireMember();
  if (!member.memberId || !(await locationReady())) redirect("/app/more");
  await ensureShare(sql, member.memberId);
  const share = (await getShare(sql, member.memberId))!;
  return (
    <>
      <PageTitle title="Location sharing" back="/app/more" />
      <div className="space-y-3">
        <Box title="Your location">
          <p className="mb-3 text-sm text-ink-soft">
            While this is on, the owner and admins see your photo on the map where you are. Turn it on when you start work and
            off when you finish. It turns itself off after {SHARE_HOURS} hours. Only your latest position is kept, and it is
            deleted when you turn this off.
          </p>
          <ShareButton on={share.until !== null} tracker={share.trackerSeenAt !== null} />
        </Box>
        <Box title="Keep sharing while you drive">
          <p className="mb-3 text-sm text-ink-soft">
            Phones pause Job To Go when TomTom opens or the screen locks. Traccar Client keeps sending your location then. Set it
            up once; after that, the button above turns both on and off.
          </p>
          <TrackerSetup token={share.token} seenAt={share.trackerSeenAt} now={Date.now()} />
        </Box>
      </div>
    </>
  );
}
