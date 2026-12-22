"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Coming back to the tab or the installed app shows what changed meanwhile on the other
 * device. Skipped while something is open or being written, so nothing moves under the hand.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let left = Date.now();
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        left = Date.now();
        return;
      }
      if (Date.now() - left < 5000) return;
      if (document.querySelector('[role="dialog"], dialog[open], textarea')) return;
      if (document.activeElement?.matches("input, select, [contenteditable]")) return;
      router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
