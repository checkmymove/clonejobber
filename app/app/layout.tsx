import type { Metadata, Viewport } from "next";
import { TabBar } from "@/components/app/tab-bar";
import { requireMember } from "@/lib/auth/member";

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
  await requireMember();
  return (
    <>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-28 pt-[calc(env(safe-area-inset-top)+1rem)]">{children}</main>
      <TabBar />
    </>
  );
}
