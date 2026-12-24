"use client";

import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed } from "lucide-react";
import { colorFor } from "@/components/team/team-ui";
import { addBaseMap } from "@/lib/geo/base-map";
import { FRESH_MS, agoLabel } from "@/lib/location/position";
import type { LivePerson } from "@/lib/location/share";
import { initials } from "@/lib/team/time";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  time: string;
  title: string;
  address: string;
  href: string;
  done: boolean;
  people: { id: string; name: string; running: boolean }[];
};

const LONDON: [number, number] = [51.5072, -0.1276];
const POLL_MS = 10_000;
const PHOTO = 46;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** Avatars of the people on a visit, stacked; a green ring while someone is clocked in. */
function visitHtml(point: MapPoint): string {
  const running = point.people.some((p) => p.running);
  const ring = running ? "box-shadow:0 0 0 3px #22c55e,0 4px 10px rgba(15,23,42,.25);" : "box-shadow:0 0 0 3px #fff,0 4px 10px rgba(15,23,42,.25);";
  if (point.people.length === 0) {
    const color = point.done ? "#94a3b8" : "#13213d";
    return `<span style="display:block;width:18px;height:18px;border-radius:999px;background:${color};${ring}"></span>`;
  }
  return `<span style="display:flex">${point.people
    .slice(0, 3)
    .map(
      (p, i) =>
        `<span title="${escape(p.name)}" style="display:grid;place-items:center;width:38px;height:38px;border-radius:999px;background:${colorFor(p.id)};color:#fff;font:700 14px/1 var(--font-sans);${ring}margin-left:${i ? -10 : 0}px;opacity:${point.done ? 0.6 : 1}">${escape(initials(p.name))}</span>`,
    )
    .join("")}</span>`;
}

/** The person's photo (initials without one) over their first name. Faded when the phone went quiet. */
function personHtml(p: LivePerson, fresh: boolean): string {
  const face = p.photo
    ? `<img src="${escape(p.photo)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
    : escape(initials(p.name));
  return `<span style="position:relative;display:block;width:${PHOTO}px;height:${PHOTO}px;opacity:${fresh ? 1 : 0.6}">
    <span style="display:grid;place-items:center;width:100%;height:100%;overflow:hidden;border-radius:999px;background:${colorFor(p.id)};color:#fff;font:700 16px/1 var(--font-sans);box-shadow:0 0 0 3px ${fresh ? "#22c55e" : "#94a3b8"},0 4px 12px rgba(15,23,42,.35)">${face}</span>
    <span style="position:absolute;top:100%;left:50%;transform:translate(-50%,6px);white-space:nowrap;padding:2px 7px;border-radius:8px;background:#13213d;color:#fff;font:700 11px/1.3 var(--font-sans)">${escape(p.name.split(" ")[0])}</span>
  </span>`;
}

function personPopup(p: LivePerson, now: number): string {
  const mph = p.speed === null ? 0 : Math.round(p.speed * 2.23694);
  const fresh = now - Date.parse(p.seenAt) < FRESH_MS;
  return `<div style="font:13px/1.4 var(--font-sans);min-width:150px">
    <div style="font-weight:700;color:#0f172a">${escape(p.name)}</div>
    ${p.client ? `<div style="color:#334155">Clocked in: ${escape(p.client)}</div>` : ""}
    ${fresh && mph >= 3 ? `<div style="color:#334155">Moving at ${mph} mph</div>` : ""}
    <div style="color:#64748b">Updated ${agoLabel(p.seenAt, now)}</div>
    ${p.accuracy !== null && p.accuracy > 100 ? `<div style="color:#64748b">Within about ${Math.round(p.accuracy)} m</div>` : ""}
  </div>`;
}

/** Asks where everyone is every 10 seconds, while the page is in view. */
function useLivePeople(on: boolean) {
  const [state, setState] = useState<{ people: LivePerson[]; at: number; ok: boolean }>({ people: [], at: 0, ok: true });
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const response = await fetch("/app/live", { cache: "no-store" });
          if (!response.ok) throw new Error(String(response.status));
          const { people } = (await response.json()) as { people: LivePerson[] };
          if (!stopped) setState({ people, at: Date.now(), ok: true });
        } catch {
          // Keep who is on the map: their "updated" time says how old that is.
          if (!stopped) setState((s) => ({ ...s, at: Date.now(), ok: false }));
        }
      }
      if (!stopped) {
        clearTimeout(timer);
        timer = setTimeout(ask, POLL_MS);
      }
    };
    const onVisible = () => document.visibilityState === "visible" && void ask();
    void ask();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [on]);
  return on ? state : { people: [], at: 0, ok: true };
}

/**
 * The day's visits and, over them, the photo of everyone sharing their location, moving as
 * they move. Someone with a live position is drawn there and not also on their visit's pin.
 */
export function TeamMap({
  points,
  live,
  className,
  children,
}: {
  points: MapPoint[];
  /** Off when the page shows another day. */
  live: boolean;
  className: string;
  /** Shown above the map, knowing who is on it. */
  children?: (state: { people: LivePerson[]; ok: boolean }) => React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ L: typeof import("leaflet"); map: LeafletMap; visits: LayerGroup } | null>(null);
  const markers = useRef(new Map<string, { marker: Marker; html: string }>());
  const { people, at, ok } = useLivePeople(live);

  // What "show everyone" frames: read by the button and the resize, so kept outside the render.
  const places = useRef<[number, number][]>([]);
  // The view follows new pins until the person moves the map themselves.
  const moved = useRef(false);
  const fit = (map: LeafletMap, L: typeof import("leaflet")) => {
    const all = places.current;
    if (all.length === 0) map.setView(LONDON, 10);
    else if (all.length === 1) map.setView(all[0], 13);
    else map.fitBounds(L.latLngBounds(all), { padding: [64, 64], maxZoom: 13 });
  };

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;
    let resize: ResizeObserver | null = null;
    const drawn = markers.current;
    (async () => {
      const L = (await import("leaflet")).default;
      const element = box.current;
      if (cancelled || !element) return;
      const m = L.map(element, { zoomControl: false, scrollWheelZoom: false, attributionControl: true }).setView(LONDON, 10);
      map = m;
      L.control.zoom({ position: "topright" }).addTo(m);
      addBaseMap(L, m, { traffic: true });
      const touched = () => (moved.current = true);
      element.addEventListener("pointerdown", touched);
      // The card can still be settling its size: re-measure and re-frame once it does.
      resize = new ResizeObserver(() => {
        m.invalidateSize();
        if (!moved.current) fit(m, L);
      });
      resize.observe(element);
      setReady({ L, map: m, visits: L.layerGroup().addTo(m) });
    })();
    return () => {
      cancelled = true;
      resize?.disconnect();
      drawn.clear();
      map?.remove();
      setReady(null);
    };
  }, []);

  // Redraw the visits only when they change, not on every refresh of the page around them.
  const liveIds = new Set(people.map((p) => p.id));
  const signature = JSON.stringify(points.map((p) => ({ ...p, people: p.people.filter((x) => !liveIds.has(x.id)) })));
  // The names in the pop-up stay complete.
  const names = JSON.stringify(points.map((p) => p.people.map((x) => x.name)));
  useEffect(() => {
    if (!ready) return;
    const { L, visits } = ready;
    const crew = JSON.parse(names) as string[][];
    visits.clearLayers();
    for (const [i, point] of (JSON.parse(signature) as MapPoint[]).entries()) {
      const width = point.people.length ? 38 + Math.min(point.people.length - 1, 2) * 28 : 18;
      const height = point.people.length ? 38 : 18;
      const icon = L.divIcon({ className: "", html: visitHtml(point), iconSize: [width, height], iconAnchor: [width / 2, height / 2] });
      L.marker([point.lat, point.lng], { icon, title: point.title })
        .addTo(visits)
        .bindPopup(
          `<div style="font:13px/1.4 var(--font-sans);min-width:180px">
            <div style="font-weight:700;color:#0f172a">${escape(point.time)} · ${escape(point.title)}</div>
            <div style="color:#64748b">${escape(point.address)}</div>
            <div style="margin-top:4px;color:#334155">${crew[i].map(escape).join(", ") || "Unassigned"}</div>
            <a href="${escape(point.href)}" style="display:inline-block;margin-top:6px;font-weight:600;color:#1d4ed8">Open job</a>
          </div>`,
        );
    }
  }, [ready, signature, names]);

  useEffect(() => {
    if (!ready) return;
    const { L, map } = ready;
    const drawn = markers.current;
    const now = Date.now();
    for (const [id, { marker }] of drawn) {
      if (people.some((p) => p.id === id)) continue;
      marker.remove();
      drawn.delete(id);
    }
    for (const p of people) {
      const html = personHtml(p, now - Date.parse(p.seenAt) < FRESH_MS);
      const icon = () => L.divIcon({ className: "", html, iconSize: [PHOTO, PHOTO], iconAnchor: [PHOTO / 2, PHOTO / 2] });
      let entry = drawn.get(p.id);
      if (!entry) {
        const marker = L.marker([p.lat, p.lng], { icon: icon(), title: p.name, zIndexOffset: 1000 }).addTo(map).bindPopup("", { offset: [0, -12] });
        entry = { marker, html };
        drawn.set(p.id, entry);
      }
      if (entry.html !== html) {
        entry.marker.setIcon(icon());
        entry.html = html;
      }
      entry.marker.setPopupContent(personPopup(p, now));
      if (!entry.marker.getLatLng().equals([p.lat, p.lng])) {
        // Slides to the new place. Only for this move: Leaflet uses the same property to zoom.
        const element = entry.marker.getElement();
        if (element) {
          element.style.transition = "transform 1s linear";
          setTimeout(() => (element.style.transition = ""), 1000);
        }
        entry.marker.setLatLng([p.lat, p.lng]);
      }
    }
  }, [ready, people, at]);

  // Frame everything when someone or some visit appears or goes, never because someone moved.
  const who = [...points.map((p) => p.id), ...people.map((p) => p.id)].join();
  useEffect(() => {
    places.current = [...points, ...people].map((p) => [p.lat, p.lng]);
  });
  useEffect(() => {
    if (ready && !moved.current) fit(ready.map, ready.L);
  }, [ready, who]);

  return (
    <>
      {children?.({ people, ok })}
      {/* isolate: Leaflet's own z-indexes must not cover the bar, the sheets or the buttons. */}
      <div className={`relative isolate z-0 overflow-hidden ${className}`}>
        <div ref={box} className="h-full w-full bg-slate-100" aria-label="Map of the team and today’s visits" />
        <button
          type="button"
          onClick={() => {
            if (!ready) return;
            moved.current = false;
            fit(ready.map, ready.L);
          }}
          aria-label="Show everyone"
          title="Show everyone"
          className="absolute right-[10px] top-[86px] z-[1000] grid h-[34px] w-[34px] place-items-center rounded-[4px] border-2 border-black/20 bg-white text-slate-800 hover:bg-slate-50"
        >
          <LocateFixed size={17} />
        </button>
        {points.length === 0 && people.length === 0 ? (
          <p className="pointer-events-none absolute inset-x-0 bottom-6 z-[1000] mx-auto w-fit rounded-lg bg-white/90 px-3 py-1.5 text-xs text-slate-600 shadow">
            {live ? "No visits with a postcode, and no one sharing their location" : "No visits with a postcode on this day"}
          </p>
        ) : null}
      </div>
    </>
  );
}
