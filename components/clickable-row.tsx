"use client";

import { useRouter } from "next/navigation";
import { startNavigationProgress } from "@/components/navigation-progress";

// Whole-row navigation for list tables: the row highlights on hover and a click
// anywhere on it opens `href`, or calls `onOpen` (e.g. an edit pop-up). Inner
// links/buttons keep their own behaviour.
export function ClickableRow({
  href,
  onOpen,
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
} & ({ href: string; onOpen?: never } | { href?: never; onOpen: () => void })) {
  const router = useRouter();
  return (
    <tr
      onClick={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("a,button,input,select,textarea")) return;
        if (onOpen) onOpen();
        else {
          startNavigationProgress(href);
          router.push(href);
        }
      }}
      className={`cursor-pointer border-b border-line last:border-0 hover:bg-[#f7f8f8] ${className}`}
    >
      {children}
    </tr>
  );
}
