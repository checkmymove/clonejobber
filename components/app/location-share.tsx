"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { ErrorText, attempt } from "@/components/app/ui";
import { outlineButton, primaryButton } from "@/components/app/styles";
import { deviceOf, type Device } from "@/lib/geo/directions";
import { setSharing } from "@/lib/location/actions";
import { TRACKER_START, TRACKER_STOP, agoLabel, trackerSetupLink } from "@/lib/location/position";

const SEND_MS = 20_000;

const where = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 }),
  );

const send = (p: GeolocationPosition) =>
  fetch("/app/live", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed }),
  });

/**
 * Says on every page that sharing is on and, while the app is on screen, sends the position.
 * A phone stops a web page as soon as another app opens, TomTom included: from then on it is
 * Traccar Client (`tracker`) that sends.
 */
export function SharingBar({ until, tracker }: { until: string; tracker: boolean }) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stopped) return;
      if (Date.now() > Date.parse(until)) {
        router.refresh();
        return;
      }
      if (document.visibilityState === "visible") {
        try {
          const position = await where();
          setBlocked(false);
          if (!stopped) await send(position);
        } catch (error) {
          // Only a refusal is worth a warning: no signal passes by itself.
          if ((error as GeolocationPositionError)?.code === 1) setBlocked(true);
        }
      }
      if (!stopped) timer = setTimeout(tick, SEND_MS);
    };
    void (async () => {
      // With Traccar connected there is no need to ask for the browser's permission too.
      if (tracker) {
        const state = await navigator.permissions?.query({ name: "geolocation" }).then((s) => s.state, () => "prompt");
        if (state !== "granted") return;
      }
      await tick();
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [until, tracker, router]);

  const warn = blocked && !tracker;
  const time = new Date(until).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "2-digit", hour12: true });
  return (
    <Link
      href="/app/more/location"
      className={`mb-3 flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold ${warn ? "bg-rose-50 text-rose-800" : "bg-accent-soft text-accent"}`}
    >
      <MapPin size={16} aria-hidden />
      <span className="flex-1">{warn ? "Location is blocked on this phone" : `Sharing your location until ${time}`}</span>
      <span className="underline">{warn ? "Fix" : "Turn off"}</span>
    </Link>
  );
}

/** Turns the person's own sharing on or off, and Traccar Client with it once it is connected. */
export function ShareButton({ on, tracker }: { on: boolean; tracker: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggle = async () => {
    setPending(true);
    setMessage(null);
    if (!on && !tracker) {
      try {
        await where();
      } catch (error) {
        if ((error as GeolocationPositionError)?.code === 1) {
          setMessage("This phone is blocking your location. Allow it for Job To Go in the phone's settings, then try again.");
          setPending(false);
          return;
        }
      }
    }
    const result = await attempt(() => setSharing(!on));
    setPending(false);
    if (!result.ok) {
      setMessage(result.message ?? "Could not change it.");
      return;
    }
    router.refresh();
    if (tracker) window.location.href = on ? TRACKER_STOP : TRACKER_START;
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={toggle} disabled={pending} className={on ? outlineButton : primaryButton}>
        <MapPin size={18} aria-hidden /> {pending ? "One moment…" : on ? "Stop sharing" : "Share my location"}
      </button>
      <ErrorText>{message}</ErrorText>
    </div>
  );
}

const STORE: Record<Exclude<Device, "computer">, string> = {
  iphone: "https://apps.apple.com/gb/app/traccar-client/id843156974",
  android: "https://play.google.com/store/apps/details?id=org.traccar.client",
};

/** Connecting Traccar Client, once per phone. */
export function TrackerSetup({ token, seenAt, now }: { token: string; seenAt: string | null; now: number }) {
  const [phone, setPhone] = useState<{ device: Device; origin: string } | null>(null);
  useEffect(() => setPhone({ device: deviceOf(navigator.userAgent, navigator.maxTouchPoints), origin: window.location.origin }), []);
  const step = "text-[15px] font-bold text-ink";
  const note = "mb-2 text-sm text-ink-soft";
  if (phone?.device === "computer") return <p className="text-sm text-ink-soft">Open this page on your phone to connect it.</p>;
  return (
    <>
      {seenAt ? (
        <p className="mb-3 rounded-xl bg-accent-soft p-3 text-sm font-bold text-accent">✓ Connected. Last contact {agoLabel(seenAt, now)}.</p>
      ) : null}
      <ol className="space-y-4">
        <li>
          <p className={step}>1. Install Traccar Client</p>
          <p className={note}>It&apos;s free. Come back here after installing it.</p>
          <a href={phone ? STORE[phone.device] : undefined} target="_blank" rel="noreferrer" className={outlineButton}>
            {phone?.device === "android" ? "Open Google Play" : "Open the App Store"}
          </a>
        </li>
        <li>
          <p className={step}>2. Connect this phone</p>
          <p className={note}>Traccar Client opens and asks to change its settings. Tap OK, then come back here.</p>
          <a href={phone ? trackerSetupLink(phone.origin, token) : undefined} className={outlineButton}>Connect</a>
        </li>
        <li>
          <p className={step}>3. Allow your location</p>
          <p className={note}>
            When the phone asks, choose {phone?.device === "android" ? "“Allow all the time”" : "“Allow While Using App”, then “Change to Always Allow”"}.
            Then come back here: this page will say Connected.
          </p>
          <a href={TRACKER_START} className={outlineButton}>Start Traccar Client</a>
        </li>
      </ol>
    </>
  );
}
