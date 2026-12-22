"use client";

import Link from "next/link";
import { useState } from "react";
import { Box, Field, inputClass } from "@/components/app/ui";

export type ClientChoice = { id: string; name: string; phone: string; address: string; postcode: string };

/** Client of a new request, quote, job or invoice. Fixed when the document already has one. */
export function ClientPicker({
  clients,
  client,
  onChange,
  error,
  fixed = false,
}: {
  clients: ClientChoice[];
  client: ClientChoice | null;
  onChange: (client: ClientChoice | null) => void;
  error?: string;
  fixed?: boolean;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = query ? clients.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(query)).slice(0, 8) : [];
  return (
    <Box title="Client" action={client ? null : <Link href="/app/new/client" className="text-sm font-bold text-accent">New client</Link>}>
      {client ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-bold text-ink">{client.name}</p>
          {fixed ? null : <button type="button" onClick={() => onChange(null)} className="min-h-11 text-sm font-bold text-accent">Change</button>}
        </div>
      ) : (
        <>
          <Field label="Find a client" error={error}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or phone" autoComplete="off" className={inputClass} />
          </Field>
          <ul className="divide-y divide-line">
            {matches.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onChange(c)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm text-ink">
                  <span className="font-bold">{c.name}</span> <span className="text-ink-soft">{c.phone}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Box>
  );
}
