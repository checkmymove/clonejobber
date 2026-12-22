"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { inputClass } from "@/components/app/ui";

/** Searches while typing, after a short pause. */
export function SearchBox({ q, kind }: { q: string; kind: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const sent = useRef(q);
  useEffect(() => {
    const text = value.trim();
    if (text === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = text;
      const query = new URLSearchParams();
      if (text) query.set("q", text);
      if (kind) query.set("kind", kind);
      router.replace(`/app/search?${query}`);
    }, 350);
    return () => clearTimeout(timer);
  }, [value, kind, router]);
  return (
    <div className="relative mt-3">
      <Search size={18} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
      <input type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Name, phone, number…" aria-label="Search" className={`${inputClass} pl-10`} />
    </div>
  );
}
