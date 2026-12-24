"use client";

import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";
import { deviceOf, directionsTo, type Device, type Place } from "@/lib/geo/directions";

/** Directions in TomTom GO on the phone; see lib/geo/directions for what opens where. */
export function DirectionsLink({
  address,
  place,
  className = "inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white",
  children,
}: {
  address: string;
  /** Coordinates of the address; null when it has no known postcode. */
  place: Place | null;
  className?: string;
  /** Replaces the icon and the word "Directions". */
  children?: React.ReactNode;
}) {
  const [device, setDevice] = useState<Device>("computer");
  const [tapped, setTapped] = useState(false);
  useEffect(() => setDevice(deviceOf(navigator.userAgent, navigator.maxTouchPoints)), []);
  const { href, other, tomtom } = directionsTo(address, place, device);
  return (
    <>
      <a
        href={href}
        // A new tab for a web map; an app link has to open from this one.
        {...(tomtom ? {} : { target: "_blank", rel: "noreferrer" })}
        onClick={() => setTapped(true)}
        aria-label={children ? `Directions to ${address}` : undefined}
        className={className}
      >
        {children ?? <><Navigation size={16} aria-hidden /> Directions</>}
      </a>
      {tapped && tomtom && device === "iphone" ? (
        <a href={other} target="_blank" rel="noreferrer" className="order-last w-full py-1 text-sm font-semibold text-accent underline">
          TomTom didn&apos;t open? Use Maps
        </a>
      ) : null}
    </>
  );
}
