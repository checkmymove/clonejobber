"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { Briefcase, CircleUserRound, Clock, FileText, Inbox, Plus, Receipt, ReceiptText, type LucideIcon } from "lucide-react";
import { Sheet } from "@/components/app/ui";

type Item = { href: string; label: string; icon: LucideIcon };

const EXPENSE: Item = { href: "/app/new/expense", label: "Expense", icon: Receipt };

/** The "+" of the main tabs. The visit screen has the camera in its place. */
export function PlusButton({ manager, desktop }: { manager: boolean; desktop: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!["/app", "/app/schedule", "/app/timesheet", "/app/search"].includes(path)) return null;
  // Quote, job and invoice forms are desktop pages, which only the owner's login opens.
  const desk = (item: Item) => (desktop ? [item] : []);
  const items: Item[] = manager
    ? [
        { href: "/app/new/request", label: "Request", icon: Inbox },
        ...desk({ href: "/cotacoes/novo", label: "Quote", icon: FileText }),
        ...desk({ href: "/servicos/novo", label: "Job", icon: Briefcase }),
        ...desk({ href: "/faturas/novo", label: "Invoice", icon: ReceiptText }),
        { href: "/app/new/client", label: "Client", icon: CircleUserRound },
        { href: "/app/timesheet?add=1", label: "Time", icon: Clock },
        EXPENSE,
      ]
    : [{ href: "/app/timesheet", label: "Time", icon: Clock }, EXPENSE];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Create"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-accent text-white shadow-lg"
      >
        <Plus size={26} />
      </button>
      {open ? (
        <Sheet title="Create" onClose={close}>
          <ul className="divide-y divide-line">
            {items.map(({ href, label, icon: Icon }) => (
              <li key={label}>
                <Link href={href} onClick={close} className="flex min-h-12 items-center gap-3 text-[15px] font-bold text-ink">
                  <Icon size={20} className="text-accent" aria-hidden /> {label}
                </Link>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
    </>
  );
}
