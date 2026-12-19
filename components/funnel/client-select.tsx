"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, Plus } from "lucide-react";
import { NewClientModal, type CreatedClient } from "@/components/requests/new-client-modal";
import { AddPropertyModal } from "@/components/funnel/add-property-modal";
import { loadClientProperties } from "@/lib/clients/actions";
import type { ClientPropertyOption } from "@/lib/clients/queries";

export type RichClient = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  status?: string;
  address_line?: string | null;
  city?: string | null;
  postcode?: string | null;
  country?: string | null;
};

function fullName(c: RichClient) {
  return `${c.first_name} ${c.last_name}`.trim();
}

function addressLine(c: RichClient) {
  const parts = [c.address_line, c.city, c.country, c.postcode].filter(Boolean);
  return parts.length ? parts.join(", ") : "No address on file";
}

/** The client's default address as one line ("" when none is on file). */
export function clientDefaultAddress(c: RichClient) {
  return [c.address_line, c.city, c.postcode].filter(Boolean).join(", ");
}

/** The address on the client card, clickable: lists every address the client has used. */
function AddressPicker({
  clientId,
  value,
  onChange,
}: {
  clientId: string;
  value: string;
  onChange: (address: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ClientPropertyOption[] | null>(null);
  const [adding, setAdding] = useState(false);
  const loadedFor = useRef("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOptions(null);
    loadedFor.current = "";
  }, [clientId]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && loadedFor.current !== clientId) {
      loadedFor.current = clientId;
      try {
        setOptions(await loadClientProperties(clientId));
      } catch {
        setOptions([]);
      }
    }
  };

  const same = (a: string, b: string) =>
    a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");

  return (
    <div ref={wrapRef} className="relative mt-1.5">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-expanded={open}
        className="group flex w-full items-start gap-1.5 rounded-md text-left text-[14px] leading-5 text-[#1f2a30] hover:text-[#042b3c]"
      >
        <span className="min-w-0 flex-1 group-hover:underline group-hover:underline-offset-2">
          {value || "No address on file"}
        </span>
        <ChevronDown
          size={16}
          className={`mt-0.5 shrink-0 text-[#5d6f78] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-[#d5dde1] bg-white shadow-xl">
          <p className="border-b border-[#eef2f3] px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-[#5d6f78]">
            Select a property
          </p>
          <div className="max-h-[300px] overflow-y-auto">
            {options === null ? (
              <p className="px-4 py-4 text-sm text-[#667880]">Loading addresses…</p>
            ) : options.length === 0 ? (
              <p className="px-4 py-4 text-sm text-[#667880]">
                This client has no address on file yet.
              </p>
            ) : (
              options.map((o) => {
                const active = same(o.address, value);
                return (
                  <button
                    key={`${o.label}-${o.address}`}
                    type="button"
                    onClick={() => {
                      onChange(o.address);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 border-b border-[#eef2f3] px-4 py-3 text-left hover:bg-[#f7faf7] ${
                      active ? "bg-[#f2f8f0]" : ""
                    }`}
                  >
                    <MapPin size={16} className="mt-0.5 shrink-0 text-[#388623]" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[#1f2a30]">{o.address}</span>
                      <span className="block text-[12.5px] text-[#5d6f78]">
                        {o.label}
                        {o.primary ? " · Primary" : ""}
                      </span>
                    </span>
                    {active ? <Check size={16} className="mt-0.5 shrink-0 text-[#388623]" /> : null}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-[#e6ebed] p-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAdding(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-[15px] font-bold text-[#388623] hover:bg-[#f2f8f0]"
            >
              <Plus size={18} strokeWidth={2.6} />
              Create new property
            </button>
          </div>
        </div>
      ) : null}
      {adding ? (
        <AddPropertyModal
          clientId={clientId}
          onClose={() => setAdding(false)}
          onSaved={(property) => {
            setAdding(false);
            // Saved properties come before request and job addresses, as in the list from the server.
            setOptions((prev) => {
              const list = prev ?? [];
              const saved = list.filter((o) => o.label.startsWith("Property ·") || o.label === "Property");
              const rest = list.filter((o) => !saved.includes(o));
              return [...saved, property, ...rest];
            });
            onChange(property.address);
          }}
        />
      ) : null}
    </div>
  );
}

/** The chosen client: name, address and contacts. Without `onChangeClient` the client is fixed. */
export function ClientSummaryCard({
  client,
  address,
  onChangeClient,
  onAddressChange,
}: {
  client: RichClient;
  address?: string;
  onChangeClient?: () => void;
  /** Makes the address clickable, to pick another of the client's addresses. */
  onAddressChange?: (address: string) => void;
}) {
  return (
    <div className="rounded-xl border border-[#d5dde1] bg-white px-4 py-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-bold text-[#042b3c]">
          {fullName(client)}{" "}
          <span aria-hidden className="ml-1 inline-block h-2 w-2 rounded-full bg-[#4a90d9]" />
        </p>
        {onChangeClient ? (
          <button
            type="button"
            aria-label="Change client"
            onClick={onChangeClient}
            className="px-1 text-lg font-bold leading-none text-[#042b3c]"
          >
            …
          </button>
        ) : null}
      </div>
      {onAddressChange ? (
        <AddressPicker
          clientId={client.id}
          value={address || clientDefaultAddress(client)}
          onChange={onAddressChange}
        />
      ) : (
      <p className="mt-1.5 text-[14px] leading-5 text-[#1f2a30]">
        {address ? (
          address
        ) : (
          <>
            {client.address_line ? (
              <>
                {client.address_line}
                <br />
              </>
            ) : null}
            {[client.city, client.country, client.postcode].filter(Boolean).join(", ") ||
              (client.address_line ? null : "No address on file")}
          </>
        )}
      </p>
      )}
      <p className="mt-1.5 text-[14px] font-semibold text-[#2e7d1b]">{client.phone || "No phone"}</p>
      <p className="text-[14px] font-semibold text-[#2e7d1b] underline underline-offset-2">{client.email}</p>
    </div>
  );
}

export function ClientSelect({
  clients,
  value,
  onChange,
  leadSources = [],
  error,
  disabled,
  address,
  onAddressChange,
}: {
  clients: RichClient[];
  value: string;
  onChange: (id: string) => void;
  leadSources?: { id: string; name: string }[];
  error?: string;
  disabled?: boolean;
  /** Shown on the selected client's card instead of the address on the client record. */
  address?: string;
  /** Makes the card's address clickable, to pick another of the client's addresses. */
  onAddressChange?: (address: string) => void;
}) {
  const [list, setList] = useState<RichClient[]>(clients);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => setList(clients), [clients]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open ]);

  const selected = useMemo(
    () => list.find((c) => c.id === value) ?? null,
    [list, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      `${c.first_name} ${c.last_name} ${c.email} ${c.phone ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [list, query]);

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery("");
  };

  const handleCreated = (c: CreatedClient) => {
    setList((prev) => [...prev.filter((p) => p.id !== c.id), c]);
    onChange(c.id);
    setOpen(false);
    setQuery("");
  };

  return (
    <div>
      <div ref={wrapRef} className="relative">
        <input
          aria-label="Select a client"
          placeholder="Select a client"
          value={open ? query : selected ? fullName(selected) : query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setQuery(selected ? "" : query);
            setOpen(true);
          }}
          className="h-[52px] w-full rounded-xl border-2 border-[#042b3c]/60 bg-white px-4 text-[16px] text-[#042b3c] outline-none placeholder:text-[#667880] focus:border-[#042b3c] disabled:bg-[#f7f8f8]"
        />
        {open && !disabled ? (
          <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-[#d5dde1] bg-white shadow-xl">
            <div className="max-h-[320px] overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[#667880]">
                  No clients match “{query}”.
                </p>
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pick(c.id)}
                    className="flex w-full items-start justify-between gap-3 border-b border-[#eef2f3] px-4 py-3 text-left hover:bg-[#f7faf7]"
                  >
                    <span className="min-w-0">
                      <span className="block text-[16px] font-bold text-[#1f2a30]">
                        {fullName(c)}
                      </span>
                      <span className="mt-0.5 block truncate text-[14px] text-[#5d6f78]">
                        {addressLine(c)}
                      </span>
                      <span className="block truncate text-[14px] text-[#5d6f78]">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </span>
                    </span>
                    <span
                      className={`mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${
                        c.status === "active"
                          ? "bg-[#e7f0e2] text-[#2f5b25]"
                          : "bg-[#e3eefb] text-[#2c5f8a]"
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          c.status === "active" ? "bg-[#3f7d2c]" : "bg-[#4a90d9]"
                        }`}
                      />
                      {c.status === "active" ? "Active" : "Lead"}
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="border-t border-[#e6ebed] p-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-[15px] font-bold text-[#388623] hover:bg-[#f2f8f0]"
              >
                <Plus size={18} strokeWidth={2.6} />
                Create new client
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {!value && !disabled ? (
        <p className="mt-1.5 text-sm font-semibold text-[#d34545]">
          {error || "Select a client"}
        </p>
      ) : null}

      {selected ? (
        <div className="mt-3">
          <ClientSummaryCard
            client={selected}
            address={address}
            onAddressChange={onAddressChange}
            onChangeClient={() => {
              onChange("");
              setQuery("");
              setOpen(true);
            }}
          />
        </div>
      ) : null}

      <NewClientModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        leadSources={leadSources}
        onCreated={handleCreated}
      />
    </div>
  );
}
