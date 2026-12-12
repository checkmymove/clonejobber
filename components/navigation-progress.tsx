"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const START_EVENT = "jobtogo:navigation-start";

/** For navigation without a link (router.push): shows the bar until `href` is on screen. */
export function startNavigationProgress(href: string) {
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: href }));
}

/**
 * Thin bar at the top from the click until the next page is on screen, so every click
 * answers at once, filters and tabs included (they keep the old rows meanwhile).
 *
 * This is here instead of loading.tsx files on purpose: with those, a filter clicked right
 * after a full page load never navigated (Next 15.5, React 19.0), and lists took 300 ms
 * longer because React holds a fallback on screen that long.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [active, setActive] = useState(false);

  useEffect(() => setActive(false), [pathname, search]);

  useEffect(() => {
    function start(href: string) {
      const to = new URL(href, window.location.href);
      const here = window.location;
      if (to.origin !== here.origin || to.pathname.startsWith("/api/")) return;
      if (to.pathname === here.pathname && to.search === here.search) return;
      setActive(true);
    }
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link?.href || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      start(link.href);
    }
    const onStart = (event: Event) => start((event as CustomEvent<string>).detail);
    document.addEventListener("click", onClick);
    window.addEventListener(START_EVENT, onStart);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener(START_EVENT, onStart);
    };
  }, []);

  // A navigation that never lands (offline, cancelled) must not leave the bar running.
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setActive(false), 15_000);
    return () => window.clearTimeout(timer);
  }, [active]);

  if (!active) return null;
  return (
    <div role="progressbar" aria-label="Loading page" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div className="nav-progress h-full bg-[#1d4ed8]" />
    </div>
  );
}
