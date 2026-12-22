"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";

export type DayPin = { id: string; lat: number; lng: number; label: string; title: string; done: boolean };

const LONDON: [number, number] = [51.5072, -0.1276];
const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

function pinHtml(pin: DayPin, active: boolean): string {
  const background = pin.done ? "#64748b" : active ? "#2f7d3b" : "#123035";
  return `<span style="position:absolute;left:0;bottom:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center">
    <span style="white-space:nowrap;padding:5px 9px;border-radius:10px;background:${background};color:#fff;font:700 13px/1.1 var(--font-sans);box-shadow:0 2px 8px rgba(15,23,42,.35);${active ? "outline:3px solid #fff;" : ""}">${escape(pin.label)}</span>
    <span style="width:0;height:0;border:6px solid transparent;border-top-color:${background};border-bottom:0"></span>
  </span>`;
}

/** One pin per visit with its time; a finished one turns grey with a tick. Follows `active`. */
export function DayMap({
  pins,
  active,
  onSelect,
  className,
}: {
  pins: DayPin[];
  active: string | null;
  onSelect: (id: string) => void;
  className: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: LeafletMap; draw: (id: string | null, move: boolean) => void } | null>(null);
  const select = useRef(onSelect);
  const current = useRef(active);
  useEffect(() => {
    select.current = onSelect;
    current.current = active;
  });
  const signature = JSON.stringify(pins);

  useEffect(() => {
    const list = JSON.parse(signature) as DayPin[];
    let cancelled = false;
    let resize: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      const m = L.map(box.current, { zoomControl: false, attributionControl: true }).setView(LONDON, 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const markers = new Map<string, Marker>();
      for (const pin of list) {
        const marker = L.marker([pin.lat, pin.lng], { title: pin.title }).addTo(m);
        marker.on("click", () => select.current(pin.id));
        markers.set(pin.id, marker);
      }
      const draw = (id: string | null, move: boolean) => {
        for (const pin of list) {
          const marker = markers.get(pin.id);
          marker?.setIcon(L.divIcon({ className: "", html: pinHtml(pin, pin.id === id), iconSize: [0, 0] }));
          marker?.setZIndexOffset(pin.id === id ? 1000 : 0);
        }
        const target = list.find((p) => p.id === id);
        if (move && target) m.panTo([target.lat, target.lng]);
      };
      const fit = () => {
        if (list.length === 1) m.setView([list[0].lat, list[0].lng], 13);
        else if (list.length) m.fitBounds(L.latLngBounds(list.map((p) => [p.lat, p.lng] as [number, number])), { padding: [48, 48], maxZoom: 13 });
      };
      draw(current.current, false);
      fit();
      map.current = { map: m, draw };
      resize = new ResizeObserver(() => {
        m.invalidateSize();
        fit();
      });
      resize.observe(box.current);
    })();
    return () => {
      cancelled = true;
      resize?.disconnect();
      map.current?.map.remove();
      map.current = null;
    };
  }, [signature]);

  useEffect(() => map.current?.draw(active, true), [active]);

  // isolate: Leaflet's own z-indexes must not cover the bar, the sheets or the buttons.
  return <div ref={box} aria-label="Map of the visits" className={`isolate z-0 bg-slate-100 ${className}`} />;
}
