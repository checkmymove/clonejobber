"use client";

import { useEffect, useRef, useState } from "react";
import { outlineButton, primaryButton } from "@/components/app/ui";

const WIDTH = 900;
const HEIGHT = 420;

/** Draw with a finger or pencil; Confirm hands the drawing over as a PNG data URL. */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const blank = () => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = "#123035";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  };
  useEffect(blank, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * WIDTH, y: ((e.clientY - box.top) / box.height) * HEIGHT };
  };

  const line = (to: { x: number; y: number }) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !last.current) return;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    last.current = to;
  };

  return (
    <div>
      <p className="mb-1 text-sm font-bold text-ink">Signature</p>
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        aria-label="Signature area"
        className={`w-full touch-none rounded-xl border-2 bg-white ${confirmed ? "border-accent" : "border-dashed border-line"}`}
        style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        onPointerDown={(e) => {
          if (confirmed) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = point(e);
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          line(point(e));
          if (!drawn) setDrawn(true);
        }}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      {confirmed ? <p className="mt-1 text-sm font-bold text-accent">✓ Signature confirmed</p> : null}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            blank();
            setDrawn(false);
            setConfirmed(false);
            onChange(null);
          }}
          className={outlineButton}
        >
          Clear
        </button>
        <button
          type="button"
          disabled={!drawn || confirmed}
          onClick={() => {
            setConfirmed(true);
            onChange(canvas.current?.toDataURL("image/png") ?? null);
          }}
          className={primaryButton}
        >
          Confirm
        </button>
      </div>
    </div>
  );
}
