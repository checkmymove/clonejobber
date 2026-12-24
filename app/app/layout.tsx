import type { Metadata, Viewport } from "next";
import { PlusButton } from "@/components/app/plus-button";
import { TabBar } from "@/components/app/tab-bar";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { SharingBar } from "@/components/app/location-share";
import { requireMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { locationReady } from "@/lib/location/ready";
import { getShare } from "@/lib/location/share";

export const metadata: Metadata = {
  title: "Job To Go",
  appleWebApp: { capable: true, title: "Job To Go" },
  icons: { apple: "/icons/app-180.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#123035",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const manager = member.role === "admin";
  const share = member.memberId && (await locationReady()) ? await getShare(sql, member.memberId) : null;
  return (
    <>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-40 md:max-w-3xl pt-[calc(env(safe-area-inset-top)+1rem)]">
        {share?.until ? <SharingBar until={share.until} tracker={Boolean(share.trackerSeenAt)} /> : null}
        {children}
      </main>
      <PlusButton manager={manager} />
      <RefreshOnReturn />
      <TabBar manager={manager} />
    </>
  );
}
