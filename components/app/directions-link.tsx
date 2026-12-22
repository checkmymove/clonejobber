"use client";

import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";

/** Opens the phone's own maps app: Apple Maps on iPhone and iPad, Google Maps elsewhere. */
export function DirectionsLink({ address }: { address: string }) {
  const [apple, setApple] = useState(false);
  useEffect(() => setApple(/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)), []);
  const to = encodeURIComponent(address);
  return (
    <a
      href={apple ? `https://maps.apple.com/?daddr=${to}` : `https://www.google.com/maps/dir/?api=1&destination=${to}`}
      target="_blank"
      rel="noreferrer"
      className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white"
    >
      <Navigation size={16} aria-hidden /> Directions
    </a>
  );
}
