"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { Box, ErrorText, Field, areaClass, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { TimeField } from "@/components/time-field";
import { createRequestFromApp } from "@/lib/requests/actions";

type ClientChoice = { id: string; name: string; phone: string; address: string; postcode: string };
type Place = { address: string; postcode: string; floor: string; lift: boolean; parking: string; bedrooms: string };
const PLACE: Place = { address: "", postcode: "", floor: "", lift: false, parking: "", bedrooms: "" };

export function NewRequestForm({ clients, services }: { clients: ClientChoice[]; services: { id: string; name: string }[] }) {
  const router = useRouter();
  const [client, setClient] = useState<ClientChoice | null>(null);
  const [search, setSearch] = useState("");
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [moveDate, setMoveDate] = useState("");
  const [moveTime, setMoveTime] = useState("");
  const [pickup, setPickup] = useState(PLACE);
  const [delivery, setDelivery] = useState(PLACE);
  const [needsPacking, setPacking] = useState(false);
  const [needsBoxes, setBoxes] = useState(false);
  const [inventory, setInventory] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const query = search.trim().toLowerCase();
  const matches = query ? clients.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(query)).slice(0, 8) : [];

  const save = () =>
    startTransition(async () => {
      const result = await attempt(() =>
        createRequestFromApp({
          clientId: client?.id ?? "", title: "", moveDate, moveTime,
          pickupAddress: pickup.address, pickupPostcode: pickup.postcode, pickupFloor: pickup.floor,
          pickupLift: pickup.lift, pickupParking: pickup.parking, pickupBedrooms: pickup.bedrooms,
          deliveryAddress: delivery.address, deliveryPostcode: delivery.postcode, deliveryFloor: delivery.floor,
          deliveryLift: delivery.lift, deliveryParking: delivery.parking, deliveryBedrooms: delivery.bedrooms,
          needsPacking, needsBoxes, serviceId, hours: "", inventory,
        }),
      );
      setErrors("errors" in result ? result.errors ?? {} : {});
      if (!result.ok) {
        setMessage(result.message ?? "Could not save the request.");
        return;
      }
      const id = "requestId" in result ? result.requestId : undefined;
      router.replace(id ? `/app/records/request/${id}` : "/app");
    });

  const stop = (title: string, key: "pickup" | "delivery", value: Place, set: (p: Place) => void) => (
    <Box title={title}>
      <div className="space-y-3">
        <Field label="Address" error={errors[`${key}Address`]}>
          <input value={value.address} onChange={(e) => set({ ...value, address: e.target.value })} className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Postcode" error={errors[`${key}Postcode`]}>
            <input autoCapitalize="characters" value={value.postcode} onChange={(e) => set({ ...value, postcode: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Floor">
            <input value={value.floor} onChange={(e) => set({ ...value, floor: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Bedrooms" error={errors[`${key}Bedrooms`]}>
            <input inputMode="numeric" value={value.bedrooms} onChange={(e) => set({ ...value, bedrooms: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Parking">
            <input value={value.parking} onChange={(e) => set({ ...value, parking: e.target.value })} className={inputClass} />
          </Field>
        </div>
        <Check label="Lift available" checked={value.lift} onChange={(lift) => set({ ...value, lift })} />
      </div>
    </Box>
  );

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Box title="Client" action={<Link href="/app/new/client" className="text-sm font-bold text-accent">New client</Link>}>
        {client ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15px] font-bold text-ink">{client.name}</p>
            <button type="button" onClick={() => setClient(null)} className="min-h-11 text-sm font-bold text-accent">Change</button>
          </div>
        ) : (
          <>
            <Field label="Find a client" error={errors.clientId}>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or phone" autoComplete="off" className={inputClass} />
            </Field>
            <ul className="divide-y divide-line">
              {matches.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setClient(c);
                      if (!pickup.address && !pickup.postcode) setPickup({ ...pickup, address: c.address, postcode: c.postcode });
                    }}
                    className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm text-ink"
                  >
                    <span className="font-bold">{c.name}</span> <span className="text-ink-soft">{c.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Box>
      <Box title="Service">
        <div className="space-y-3">
          {services.length ? (
            <Field label="Service">
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputClass}>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Move date" error={errors.moveDate}>
              <input type="date" value={moveDate} onClick={openPicker} onChange={(e) => setMoveDate(e.target.value)} className={inputClass} />
            </Field>
            <div className="text-sm font-bold text-ink">
              <span className="mb-1 block">Time</span>
              <TimeField ariaLabel="Move time" value={moveTime} onChange={setMoveTime} className={inputClass} />
            </div>
          </div>
          <Check label="Packing service" checked={needsPacking} onChange={setPacking} />
          <Check label="Boxes and materials" checked={needsBoxes} onChange={setBoxes} />
        </div>
      </Box>
      {stop("Collection address", "pickup", pickup, setPickup)}
      {stop("Delivery address", "delivery", delivery, setDelivery)}
      <Box title="Inventory list">
        <textarea aria-label="Inventory list" value={inventory} onChange={(e) => setInventory(e.target.value)} rows={5} className={areaClass} />
      </Box>
      <ErrorText>{message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : "Save request"}</button>
    </form>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[#2f7d3b]" />
      {label}
    </label>
  );
}
