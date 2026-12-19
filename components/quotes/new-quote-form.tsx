"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, ChevronDown, Hammer, Mail, Quote } from "lucide-react";
import { StickySaveBar } from "@/components/forms/sticky-save-bar";
import { TotalsEditor } from "@/components/funnel/totals-editor";
import { ServiceNameField } from "@/components/funnel/service-name-field";
import { RouteEstimateLive } from "@/components/funnel/route-estimate-live";
import type { CatalogItem } from "@/components/quotes/quote-inline-cards";
import { TimeField, toTime24 } from "@/components/time-field";
import { BoldTextArea } from "@/components/bold-text";
import { SendDialog, useSendDialog } from "@/components/funnel/send-dialog";
import {
  createQuote,
  loadQuotePrefill,
  saveQuoteAndConvert,
  saveQuoteAndPrepareSend,
  updateQuote,
} from "@/lib/quotes/actions";
import { QUOTE_TERMS } from "@/lib/quotes/terms";
import type { QuoteInventoryFile, QuotePacking, QuoteServiceChoice, QuoteStop } from "@/lib/quotes/types";
import { ClientSelect, clientDefaultAddress, type RichClient } from "@/components/funnel/client-select";
import {
  PackingServiceCard,
  RemovalServiceCard,
  RequestLocationCard,
} from "@/components/requests/request-inline-cards";
import { hasRemovalService, routeAddresses } from "@/lib/requests/edit-snapshot";
import { loadRequestEditSnapshot } from "@/lib/requests/actions";
import type { RequestEditSnapshot } from "@/lib/requests/edit-snapshot";
import { formatPounds, padMoney } from "@/lib/format";

const ink = "text-[#042b3c]";
const line = "border-[#d5dde1]";
const green = "#388623";
const field = `h-11 w-full rounded-lg border ${line} bg-white px-3 text-[15px] ${ink} outline-none placeholder:text-[#667880] focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20`;
const label = "mb-1 block text-[13px] text-[#5d6f78]";
const datePicker =
  "relative cursor-pointer pr-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0";

type Line = { id: string; name: string; qty: string; price: string; description: string };
type Client = RichClient;

export function NewQuoteForm({
  clients,
  requestId,
  sourceRequestId,
  quoteId,
  initialClientId,
  initialTitle,
  initialMoveDate,
  initialMoveTime,
  initialMessage,
  initialNotes,
  initialInventory,
  initialFiles,
  initialLines,
  initialCollection,
  initialDelivery,
  initialPacking,
  initialPropertyAddress,
  initialDiscount,
  initialTax,
  initialDeposit,
  service,
  requestServices = [],
  catalog = [],
}: {
  /** Products & Services, listed when the Service box of a line is clicked. */
  catalog?: CatalogItem[];
  /** Services of the request form, for the editable Removal Service card. */
  requestServices?: { id: string; name: string }[];
  clients: Client[];
  requestId?: string;
  sourceRequestId?: string;
  quoteId?: string;
  initialClientId?: string;
  initialTitle?: string;
  initialMoveDate?: string;
  initialMoveTime?: string;
  initialMessage?: string;
  initialNotes?: string;
  initialInventory?: string;
  initialFiles?: QuoteInventoryFile[];
  initialLines?: { name: string; description: string; qty: string; unitPrice: string }[];
  initialCollection?: QuoteStop | null;
  initialDelivery?: QuoteStop | null;
  initialPacking?: QuotePacking | null;
  /** Address shown on the client card: the saved one, or the request's collection address. */
  initialPropertyAddress?: string;
  initialDiscount?: string;
  initialTax?: string;
  initialDeposit?: string;
  service?: QuoteServiceChoice;
}) {
  const [clientId, setClientId] = useState(initialClientId ?? "");
  const [linkedRequestId, setLinkedRequestId] = useState(requestId);
  const [loadingClient, setLoadingClient] = useState(false);
  const loadSeq = useRef(0);
  const [title, setTitle] = useState(initialTitle ?? service?.name ?? "");
  const [moveDate, setMoveDate] = useState(initialMoveDate ?? "");
  const [moveTime, setMoveTime] = useState(toTime24(initialMoveTime));
  const dateRef = useRef<HTMLInputElement>(null);
  const [message] = useState(initialMessage?.trim() ? initialMessage : QUOTE_TERMS);
  const [termsOpen, setTermsOpen] = useState(false);
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [inventory, setInventory] = useState(initialInventory ?? "");
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [files, setFiles] = useState<QuoteInventoryFile[]>(initialFiles ?? []);
  const [collection, setCollection] = useState<QuoteStop | null>(initialCollection ?? null);
  const [delivery, setDelivery] = useState<QuoteStop | null>(initialDelivery ?? null);
  const [packing, setPacking] = useState<QuotePacking | null>(initialPacking ?? null);
  const [propertyAddress, setPropertyAddress] = useState(
    initialPropertyAddress ||
      initialCollection?.address?.replace(/^—$/, "") ||
      (() => {
        const c = clients.find((x) => x.id === initialClientId);
        return c ? clientDefaultAddress(c) : "";
      })(),
  );
  const [discount, setDiscount] = useState(initialDiscount ?? "");
  const [tax, setTax] = useState(initialTax ?? "");
  const [deposit, setDeposit] = useState(initialDeposit ?? "");
  const [savedQuoteId, setSavedQuoteId] = useState(quoteId);
  // The linked request, editable in place with the same pencil cards as the request page.
  const [requestSnap, setRequestSnap] = useState<RequestEditSnapshot | null>(null);
  const reloadRequest = useCallback(async () => {
    setRequestSnap(linkedRequestId ? await loadRequestEditSnapshot(linkedRequestId) : null);
  }, [linkedRequestId]);
  useEffect(() => {
    void reloadRequest();
  }, [reloadRequest]);
  const sender = useSendDialog();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [lines, setLines] = useState<Line[]>(
    initialLines?.length
      ? initialLines.map((l, i) => ({
          id: `line-${i}`,
          name: l.name,
          qty: l.qty,
          price: l.unitPrice,
          description: l.description,
        }))
      : [{ id: "line-1", name: "", qty: "1", price: "", description: "" }],
  );

  async function applyClient(id: string) {
    setClientId(id);
    const picked = clients.find((c) => c.id === id);
    setPropertyAddress(picked ? clientDefaultAddress(picked) : "");
    if (quoteId || !id) return;
    const seq = ++loadSeq.current;
    setLoadingClient(true);
    const next = await loadQuotePrefill({
      clientId: id,
      requestId: sourceRequestId,
      serviceId: service?.id,
    });
    if (seq !== loadSeq.current) return;
    setLoadingClient(false);
    if (!next) {
      setLinkedRequestId(undefined);
      setMoveDate("");
      setMoveTime("");
      setInventory("");
      setFiles([]);
      setCollection(null);
      setDelivery(null);
      setPacking(null);
      if (service) {
        setTitle(service.name);
        setLines((rows) => [
          {
            id: rows[0]?.id ?? "line-1",
            name: service.name,
            qty: "1",
            price: rows[0]?.name === service.name ? rows[0].price : service.unitPrice,
            description: service.description,
          },
        ]);
      } else {
        setTitle("");
        setLines([{ id: "line-1", name: "", qty: "1", price: "", description: "" }]);
      }
      return;
    }
    setLinkedRequestId(next.requestId);
    setTitle(service?.name ?? next.title);
    setMoveDate(next.moveDate);
    setMoveTime(toTime24(next.moveTime));
    setInventory(next.inventory);
    setFiles(next.files);
    setCollection(next.collection);
    setDelivery(next.delivery);
    setPacking(next.packing);
    // A linked request: the card starts on its collection address, as on the request.
    if (next.collection?.address && next.collection.address !== "—") {
      setPropertyAddress(next.collection.address);
    }
    setLines((rows) =>
      next.lines.map((line, i) => ({
        id: rows[i]?.id ?? `line-${i}`,
        name: line.name,
        qty: line.qty,
        price: rows[i]?.name === line.name ? rows[i].price : line.unitPrice,
        description: line.description,
      })),
    );
  }

  const subtotal = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const qty = Number(line.qty.replace(",", ".")) || 0;
        const price = Number(line.price.replace(",", ".")) || 0;
        return sum + qty * price;
      }, 0),
    [lines],
  );

  async function submit(followUp?: "send" | "job") {
    try {
      await submitOnce(followUp);
    } catch (err) {
      // Redirects after a save are thrown on purpose; anything else is a failed request.
      if (err && typeof err === "object" && String((err as { digest?: string }).digest ?? "").startsWith("NEXT_")) throw err;
      console.error("Save failed", err);
      setPending(false);
      setError("Could not save: the server returned an error. Press Save again; if it keeps failing, reload the page.");
    }
  }

  async function submitOnce(followUp?: "send" | "job") {
    setError("");
    setPending(true);
    const payload = {
      clientId,
      requestId: linkedRequestId,
      title,
      message,
      notes,
      validUntil: moveDate,
      moveTime,
      inventory,
      propertyAddress,
      discount,
      tax,
      deposit,
      lines: lines.map((l) => ({
        name: l.name,
        description: l.description,
        qty: l.qty,
        unitPrice: l.price,
      })),
    };
    const currentId = savedQuoteId;
    if (followUp === "send") {
      const prepared = await saveQuoteAndPrepareSend(currentId, payload);
      setPending(false);
      if (prepared.id) setSavedQuoteId(prepared.id);
      if (!prepared.ok || !prepared.draft) {
        setError(prepared.message || Object.values(prepared.errors ?? {})[0] || "Could not prepare the message.");
        return;
      }
      sender.show(prepared.draft);
      return;
    }
    const result =
      followUp === "job"
        ? await saveQuoteAndConvert(currentId, payload)
        : currentId
          ? await updateQuote(currentId, payload)
          : await createQuote(payload);
    setPending(false);
    if (result && !result.ok) {
      if (result.id) setSavedQuoteId(result.id);
      setError(result.message || Object.values(result.errors ?? {})[0] || "Could not save quote.");
    }
  }

  return (
    <>
    <form
      className="space-y-5 pb-24"
      onSubmit={async (event) => {
        event.preventDefault();
        await submit();
      }}
    >
      <div className="flex items-center gap-2">
        <Quote size={18} style={{ color: green }} />
        <h1 className={`text-[26px] font-bold tracking-tight ${ink}`}>
          {quoteId ? "Edit quote" : "New quote"}
        </h1>
      </div>

      <ClientSelect
        clients={clients}
        value={clientId}
        onChange={(id) => {
          void applyClient(id);
        }}
        address={propertyAddress}
        onAddressChange={setPropertyAddress}
        disabled={loadingClient}
      />
      {loadingClient ? (
        <p className="text-sm text-[#5d6f78]">Loading client and request details…</p>
      ) : null}

      <label className="block">
        <span className={label}>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="removal service" className={field} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={label}>Moving date</span>
          <span
            className="relative block cursor-pointer"
            onClick={() => {
              try {
                dateRef.current?.showPicker?.();
              } catch {
                dateRef.current?.focus();
              }
            }}
          >
            <input
              ref={dateRef}
              type="date"
              value={moveDate}
              onChange={(e) => setMoveDate(e.target.value)}
              className={`${field} ${datePicker}`}
            />
            <Calendar
              size={16}
              aria-hidden
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#5d6f78]"
            />
          </span>
        </label>
        <label className="block">
          <span className={label}>Moving time</span>
          <TimeField
            ariaLabel="Moving time"
            placeholder="Moving time"
            value={moveTime}
            onChange={setMoveTime}
            className={field}
          />
        </label>
      </div>

      {requestSnap ? (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <RequestLocationCard title="Collection Information" snapshot={requestSnap} kind="pickup" onSaved={reloadRequest} />
          <RequestLocationCard title="Delivery Information" snapshot={requestSnap} kind="delivery" onSaved={reloadRequest} />
          <RouteEstimateLive className="sm:col-span-2" {...routeAddresses(requestSnap)} />
          <PackingServiceCard snapshot={requestSnap} onSaved={reloadRequest} />
          {hasRemovalService(requestSnap) ? (
            <RemovalServiceCard snapshot={requestSnap} services={requestServices} onSaved={reloadRequest} />
          ) : null}
        </div>
      ) : (
        <>
          {collection || delivery ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {collection ? <StopCard title="Collection Information" stop={collection} /> : null}
              {delivery ? <StopCard title="Delivery Information" stop={delivery} /> : null}
              <RouteEstimateLive
                className="sm:col-span-2"
                collection={collection?.address ?? ""}
                delivery={delivery?.address ?? ""}
              />
            </div>
          ) : null}
          {packing ? (
            <section className={`rounded-lg border ${line} bg-white p-4 sm:p-5`}>
              <h2 className={`text-[17px] font-bold ${ink}`}>Packing service</h2>
              <dl className="mt-3 text-sm">
                <Fact name="Packing services" value={packing.service} />
                <Fact name="Packing materials" value={packing.materials} />
              </dl>
            </section>
          ) : null}
        </>
      )}

      <section className={`rounded-lg border ${line} bg-white p-4 sm:p-5`}>
        <h2 className={`text-[17px] font-bold ${ink}`}>Product / Service</h2>
        <div className="mt-4 space-y-6">
          {lines.map((line) => {
            const qty = Number(line.qty.replace(",", ".")) || 0;
            const price = Number(line.price.replace(",", ".")) || 0;
            return (
              <div key={line.id} className="space-y-3">
                <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_110px_150px_110px]">
                  <div className="block">
                    <span className={label}>Service</span>
                    <ServiceNameField
                      value={line.name}
                      catalog={catalog}
                      onChange={(name) => {
                        setLines((rows) =>
                          rows.map((row) => (row.id === line.id ? { ...row, name } : row)),
                        );
                        if (line.id === lines[0]?.id) {
                          setTitle((current) =>
                            !current.trim() || current === line.name ? name : current,
                          );
                        }
                      }}
                      onPick={(item) => {
                        setLines((rows) =>
                          rows.map((row) =>
                            row.id === line.id
                              ? { ...row, name: item.name, description: item.description, price: padMoney(item.price) }
                              : row,
                          ),
                        );
                        if (line.id === lines[0]?.id) {
                          setTitle((current) => (!current.trim() || current === line.name ? item.name : current));
                        }
                      }}
                      className={field}
                    />
                  </div>
                  <label className="block">
                    <span className={label}>Quantity</span>
                    <input
                      aria-label="Quantity"
                      value={line.qty}
                      onChange={(e) =>
                        setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, qty: e.target.value } : row)))
                      }
                      className={field}
                    />
                  </label>
                  <label className="block">
                    <span className={label}>Unit price</span>
                    <input
                      aria-label="Unit price"
                      placeholder="£ 0.00"
                      value={line.price}
                      onChange={(e) =>
                        setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, price: e.target.value } : row)))
                      }
                      onBlur={(e) => {
                        const price = padMoney(e.target.value);
                        setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, price } : row)));
                      }}
                      className={field}
                    />
                  </label>
                  <label className="block">
                    <span className={label}>Total</span>
                    <div className={`flex h-11 items-center justify-end rounded-lg border ${line} px-3 text-[15px] ${ink}`}>
                      {formatPounds(qty * price)}
                    </div>
                  </label>
                </div>
                <div>
                  <span className={label}>Service summary</span>
                  <BoldTextArea
                    ariaLabel="Service summary"
                    value={line.description}
                    onChange={(description) =>
                      setLines((rows) => rows.map((row) => (row.id === line.id ? { ...row, description } : row)))
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() =>
            setLines((rows) => [
              ...rows,
              { id: `line-${Date.now()}`, name: "", qty: "1", price: "", description: "" },
            ])
          }
          className="mt-4 h-9 rounded-lg px-3 text-sm font-semibold text-white"
          style={{ background: green }}
        >
          Add line item
        </button>
      </section>

      <section className={`overflow-hidden rounded-lg border ${line} bg-white`}>
        <button
          type="button"
          aria-expanded={termsOpen}
          aria-controls="quote-terms"
          onClick={() => setTermsOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className={`text-[17px] font-bold ${ink}`}>Terms and conditions</span>
          <ChevronDown
            size={18}
            aria-hidden
            className={`shrink-0 text-[#042b3c] transition-transform ${termsOpen ? "rotate-180" : ""}`}
          />
        </button>
        {termsOpen ? (
          <div
            id="quote-terms"
            className={`max-h-[420px] overflow-y-auto whitespace-pre-wrap border-t ${line} px-4 py-3 text-[14px] leading-6 ${ink}`}
          >
            {message}
          </div>
        ) : null}
      </section>


      <section className={`overflow-hidden rounded-lg border ${line} bg-white`}>
        <button
          type="button"
          aria-expanded={inventoryOpen}
          aria-controls="quote-inventory"
          onClick={() => setInventoryOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <span className={`text-[17px] font-bold ${ink}`}>Inventory list</span>
          <ChevronDown
            size={18}
            aria-hidden
            className={`shrink-0 text-[#042b3c] transition-transform ${inventoryOpen ? "rotate-180" : ""}`}
          />
        </button>
        {inventoryOpen ? (
          <div id="quote-inventory" className={`space-y-3 border-t ${line} px-4 py-3`}>
            <textarea
              aria-label="Inventory list"
              value={inventory}
              onChange={(e) => setInventory(e.target.value)}
              className={`min-h-[140px] w-full resize-y rounded-lg border ${line} px-3 py-2 text-[15px] leading-6 ${ink} outline-none focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20`}
            />
            {files.length > 0 && linkedRequestId ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {files.map((file) => {
                  const href = `/api/requests/${linkedRequestId}/files/${file.id}`;
                  return (
                    <a
                      key={file.id}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      title={file.file_name}
                    >
                      {file.mime_type.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={href}
                          alt={file.file_name}
                          className="aspect-square w-full rounded-lg border border-[#d5dde1] object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center rounded-lg border border-[#d5dde1] bg-[#f7f8f8] text-2xl">
                          📄
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <label className="block">
        <span className={label}>Internal notes</span>
        <textarea
          aria-label="Internal notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={`min-h-[72px] w-full resize-y rounded-lg border ${line} px-3 py-2 text-[15px] ${ink} outline-none focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20`}
        />
      </label>

      <div className="flex justify-end">
        <TotalsEditor
          subtotal={subtotal}
          discount={discount}
          onDiscount={setDiscount}
          tax={tax}
          onTax={setTax}
          deposit={deposit}
          onDeposit={setDeposit}
        />
      </div>

      <StickySaveBar
        cancelHref={quoteId ? `/cotacoes/${quoteId}` : "/cotacoes"}
        error={error}
        pending={pending}
        saveLabel="Save Quote"
        menuItems={[
          {
            label: "Send email & text",
            icon: <Mail size={18} />,
            onClick: () => void submit("send"),
          },
          {
            label: "Convert to Job",
            icon: <Hammer size={18} style={{ color: green }} />,
            onClick: () => void submit("job"),
          },
        ]}
      />
    </form>
    {sender.draft ? (
      <SendDialog
        draft={sender.draft}
        onClose={sender.close}
        onDone={() => router.push(`/cotacoes/${sender.draft?.id}`)}
      />
    ) : null}
    </>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-0.5">
      <dt className="text-[#5d6f78]">{name}</dt>
      <dd className={`text-right font-semibold ${ink}`}>{value}</dd>
    </div>
  );
}

function StopCard({ title, stop }: { title: string; stop: QuoteStop }) {
  const rows: [string, string][] = [
    ["Address", stop.address],
    ["Floor", stop.floor],
    ["Lift", stop.lift],
    ["Parking", stop.parking],
    ["Bedrooms", stop.bedrooms],
  ];
  return (
    <section className={`rounded-lg border ${line} bg-white p-4 sm:p-5`}>
      <h2 className={`text-[17px] font-bold ${ink}`}>{title}</h2>
      <dl className="mt-3 text-sm">
        {rows.map(([name, value]) => (
          <Fact key={name} name={name} value={value} />
        ))}
      </dl>
    </section>
  );
}
