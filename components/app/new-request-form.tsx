"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClientPicker, type ClientChoice } from "@/components/app/client-picker";
import { openPicker } from "@/components/date-field";
import { Box, ErrorText, Field, areaClass, attempt, inputClass, primaryButton } from "@/components/app/ui";
import { TimeField, toTime24 } from "@/components/time-field";
import { createRequestFromApp, saveRequestInPlace } from "@/lib/requests/actions";
import { HOURS_OPTIONS } from "@/lib/requests/constants";
import type { RequestEditSnapshot } from "@/lib/requests/edit-snapshot";

type Place = { address: string; postcode: string; floor: string; lift: boolean; parking: string; bedrooms: string };
const PLACE: Place = { address: "", postcode: "", floor: "", lift: false, parking: "", bedrooms: "" };

/** "—" is what an empty box is saved as. */
const typed = (value: string) => (value.trim() === "—" ? "" : value);

/** New request, or the edit of a saved one (saved: its values). */
export function NewRequestForm({
  clients,
  services,
  initialClient = null,
  saved,
}: {
  clients: ClientChoice[];
  services: { id: string; name: string }[];
  initialClient?: ClientChoice | null;
  saved?: RequestEditSnapshot;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ClientChoice | null>(initialClient);
  const [serviceId, setServiceId] = useState(saved ? saved.serviceIds[0] ?? "" : services[0]?.id ?? "");
  const [hours, setHours] = useState(saved?.hours ?? "");
  const [moveDate, setMoveDate] = useState(saved?.moveDate ?? "");
  const [moveTime, setMoveTime] = useState(toTime24(saved?.moveTime));
  const [pickup, setPickup] = useState<Place>(
    saved
      ? { address: saved.pickupAddress, postcode: saved.pickupPostcode, floor: typed(saved.pickupFloor), lift: saved.pickupLift, parking: typed(saved.pickupParking), bedrooms: saved.pickupBedrooms }
      : { ...PLACE, address: initialClient?.address ?? "", postcode: initialClient?.postcode ?? "" },
  );
  const [delivery, setDelivery] = useState<Place>(
    saved
      ? { address: saved.deliveryAddress, postcode: saved.deliveryPostcode, floor: typed(saved.deliveryFloor), lift: saved.deliveryLift, parking: typed(saved.deliveryParking), bedrooms: saved.deliveryBedrooms }
      : PLACE,
  );
  const [needsPacking, setPacking] = useState(saved?.needsPacking ?? false);
  const [needsBoxes, setBoxes] = useState(saved?.needsBoxes ?? false);
  const [inventory, setInventory] = useState(saved?.inventory ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = () =>
    startTransition(async () => {
      const input = {
        clientId: client?.id ?? "", title: "", moveDate, moveTime,
        pickupAddress: pickup.address, pickupPostcode: pickup.postcode, pickupFloor: pickup.floor,
        pickupLift: pickup.lift, pickupParking: pickup.parking, pickupBedrooms: pickup.bedrooms,
        deliveryAddress: delivery.address, deliveryPostcode: delivery.postcode, deliveryFloor: delivery.floor,
        deliveryLift: delivery.lift, deliveryParking: delivery.parking, deliveryBedrooms: delivery.bedrooms,
        needsPacking, needsBoxes, serviceId, hours, inventory,
      };
      // Extra stops and extra services are not on this form: they stay as saved.
      const result = await attempt(() =>
        saved
          ? saveRequestInPlace(saved.id, { ...input, serviceIds: [serviceId, ...saved.serviceIds.slice(1)].filter(Boolean) })
          : createRequestFromApp(input),
      );
      setErrors("errors" in result ? result.errors ?? {} : {});
      if (!result.ok) {
        setMessage(result.message ?? "Could not save the request.");
        return;
      }
      const id = "requestId" in result ? result.requestId : undefined;
      router.replace(id ? `/app/records/request/${id}` : "/app");
      router.refresh();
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
      <ClientPicker
        clients={clients}
        client={client}
        error={errors.clientId}
        fixed={Boolean(saved)}
        onChange={(c) => {
          setClient(c);
          if (c && !pickup.address && !pickup.postcode) setPickup({ ...pickup, address: c.address, postcode: c.postcode });
        }}
      />
      <Box title="Service">
        <div className="space-y-3">
          {services.length ? (
            <Field label="Service">
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputClass}>
                {saved && !serviceId ? <option value="">Not set</option> : null}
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
          <Field label="Hours needed">
            <select value={hours} onChange={(e) => setHours(e.target.value)} className={inputClass}>
              <option value="">Not set</option>
              {HOURS_OPTIONS.map((h) => <option key={h}>{h}</option>)}
            </select>
          </Field>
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
      <button type="submit" disabled={pending} className={primaryButton}>{pending ? "Saving…" : saved ? "Save changes" : "Save request"}</button>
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
