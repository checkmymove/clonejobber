"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, House, Menu } from "lucide-react";

const TABS = [
  { href: "/app", label: "Home", icon: House },
  { href: "/app/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/app/more", label: "More", icon: Menu },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-lg">
        {TABS.map(({ href, label, icon: Icon }) => {
          const current = href === "/app" ? path === "/app" : path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold ${current ? "text-accent" : "text-ink-mute"}`}
              >
                <Icon size={22} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
