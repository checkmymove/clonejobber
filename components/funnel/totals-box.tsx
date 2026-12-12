"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDateNumericLondon, formatGBP, penceToInput } from "@/lib/format";
import { DEPOSIT_NOTE } from "@/lib/funnel/deposit";
import { parseGbpToPence } from "@/lib/funnel/money";
import { paymentMethodLabel } from "@/lib/payments/constants";

type TotalsField = "discount" | "tax" | "total" | "deposit" | "outstanding";

/** What a click-to-edit row changes, in pence. Total and Outstanding are turned into these. */
export type TotalsPatch = { discount?: number; tax?: number; deposit?: number };

export type TotalsDeposits = {
  required: number;
  collected: number;
  deposits: { id: string; amount: number; paid_on: string; method: string }[];
};

/**
 * Subtotal, Discount, Tax, Total, Required deposit and Outstanding deposit, as on the quote
 * page. A click on a value turns it into a field; Enter or leaving the field commits it, Esc
 * cancels. Total is reached through the discount (Total = Subtotal − Discount + Tax);
 * Outstanding deposit sets the required deposit to what was collected plus the new amount.
 * onCommit saves at once (quote page) or into a draft (job Product / Service pencil).
 */
export function TotalsBox({
  subtotal,
  discount,
  tax,
  deposits,
  onCommit,
  taxLabel = "Tax",
  showTax = true,
  readOnly = false,
  after,
}: {
  /** Rows under the deposit (invoice: payments, bad debt, balances). */
  after?: ReactNode;
  /** Values only, nothing clickable (job Product / Service outside edit mode). */
  readOnly?: boolean;
  subtotal: number;
  discount: number;
  tax: number;
  /** Required and collected deposit; leave out where there is no deposit (job without a quote). */
  deposits?: TotalsDeposits | null;
  onCommit?: (patch: TotalsPatch) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
  taxLabel?: string;
  /** False leaves the tax row out. Only for documents without tax: it still counts in the total. */
  showTax?: boolean;
}) {
  const [editing, setEditing] = useState<TotalsField | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const total = Math.max(0, subtotal - discount + tax);
  const required = deposits?.required ?? 0;
  const collected = deposits?.collected ?? 0;
  const outstanding = Math.max(0, required - collected);

  const current: Record<TotalsField, number> = { discount, tax, total, deposit: required, outstanding };

  function start(field: TotalsField) {
    if (pending) return;
    setError("");
    setEditing(field);
    setDraft(penceToInput(current[field]));
  }

  async function commit() {
    if (!editing || pending) return;
    const field = editing;
    const pence = parseGbpToPence(draft);
    if (pence == null) {
      setError("Enter an amount in pounds, e.g. 250.00");
      return;
    }
    if (pence === current[field]) {
      setEditing(null);
      return;
    }
    const patch: TotalsPatch = {};
    if (field === "discount") {
      if (pence > subtotal) return setError(`Discount cannot be more than the subtotal (${formatGBP(subtotal)}).`);
      patch.discount = pence;
    } else if (field === "tax") {
      patch.tax = pence;
    } else if (field === "total") {
      const next = subtotal + tax - pence;
      if (next < 0) {
        return setError(
          `Total cannot be above ${formatGBP(subtotal + tax)}. To charge more, raise the prices in Product / Service.`,
        );
      }
      if (next > subtotal) return setError(`Total cannot be below the tax (${formatGBP(tax)}).`);
      patch.discount = next;
    } else if (field === "deposit") {
      patch.deposit = pence;
    } else {
      patch.deposit = collected + pence;
    }
    setPending(true);
    setError("");
    const result = onCommit ? await onCommit(patch) : { ok: true };
    setPending(false);
    if (!result.ok) {
      setError(result.message || "Could not save.");
      return;
    }
    setEditing(null);
  }

  function value(field: TotalsField, shown: string, strong = false) {
    if (editing === field) {
      return (
        <input
          autoFocus
          inputMode="decimal"
          aria-label={`New ${field}`}
          disabled={pending}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commit();
            } else if (e.key === "Escape") {
              setEditing(null);
              setError("");
            }
          }}
          className={cn(
            "h-8 w-32 rounded-lg border border-accent bg-white px-2 text-right text-ink outline-none ring-2 ring-accent/20",
            strong ? "text-base font-bold" : "text-sm font-semibold",
          )}
        />
      );
    }
    return <span className={cn("text-ink", strong ? "font-bold" : "font-semibold")}>{shown}</span>;
  }

  /** One clickable row: hover shows it can be edited; a click opens the field. */
  function row(field: TotalsField, label: ReactNode, shown: string, { strong = false } = {}) {
    if (readOnly) {
      return (
        <div
          className={cn(
            "flex min-h-10 items-center justify-between gap-4 px-3 py-1.5",
            strong ? "my-1.5 border-y border-line py-2.5 text-base font-bold text-ink" : "text-ink-soft",
          )}
        >
          <span>{label}</span>
          <span className={cn("text-ink", strong ? "font-bold" : "font-semibold")}>{shown}</span>
        </div>
      );
    }
    const isEditing = editing === field;
    return (
      <div
        role={isEditing ? undefined : "button"}
        tabIndex={isEditing ? undefined : 0}
        title={isEditing ? undefined : "Click to edit"}
        onClick={() => !isEditing && start(field)}
        onKeyDown={(e) => {
          if (!isEditing && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            start(field);
          }
        }}
        className={cn(
          "flex min-h-10 items-center justify-between gap-4 rounded-lg px-3 py-1.5 outline-none",
          !isEditing && "cursor-pointer hover:bg-cream focus-visible:ring-2 focus-visible:ring-accent/30",
          strong ? "my-1.5 border-y border-line py-2.5 text-base font-bold text-ink" : "text-ink-soft",
        )}
      >
        <span>{label}</span>
        {value(field, shown, strong)}
      </div>
    );
  }

  return (
    <div className="text-sm">
      <div
        className="flex min-h-10 items-center justify-between gap-4 px-3 py-1.5 text-ink-soft"
        title="Sum of the lines in Product / Service"
      >
        <span>Subtotal</span>
        <span className="font-semibold text-ink">{formatGBP(subtotal)}</span>
      </div>
      {row("discount", "Discount", discount ? `-${formatGBP(discount)}` : formatGBP(0))}
      {showTax ? row("tax", taxLabel, formatGBP(tax)) : null}
      {row("total", "Total", formatGBP(total), { strong: true })}
      {deposits ? (
        <>
          {row(
            "deposit",
            required ? (
              <>
                Required deposit
                <span className="block text-xs text-ink-mute">{DEPOSIT_NOTE}</span>
              </>
            ) : (
              "Required deposit"
            ),
            formatGBP(required),
          )}
          {deposits.deposits.map((d) => (
            <div key={d.id} className="flex min-h-10 items-center justify-between gap-4 px-3 py-1.5 text-ink-soft">
              <Link href={`/pagamentos/${d.id}`} className="text-accent underline">
                Deposit collected · {formatDateNumericLondon(d.paid_on)} · {paymentMethodLabel(d.method)}
              </Link>
              <span className="font-semibold text-ink">-{formatGBP(d.amount)}</span>
            </div>
          ))}
          {row("outstanding", "Outstanding deposit", formatGBP(outstanding))}
        </>
      ) : null}
      {after}
      {pending ? <p className="mt-2 px-3 text-sm text-ink-mute">Saving…</p> : null}
      {error ? <p className="mt-2 px-3 text-sm font-semibold text-rose-700">{error}</p> : null}
    </div>
  );
}
