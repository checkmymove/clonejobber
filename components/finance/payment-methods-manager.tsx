"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Banknote,
  CreditCard,
  Landmark,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  Wallet,
  Zap,
} from "lucide-react";
import { PAYMENT_METHODS, accountLabel, isAccountMethod } from "@/lib/payments/constants";
import {
  addPaymentAccount,
  deletePaymentAccount,
  movePaymentAccount,
  renamePaymentAccount,
  setPaymentAccountActive,
  type AccountActionResult,
} from "@/lib/finance/account-actions";

type Account = {
  id: string;
  method: string;
  name: string;
  provider: string;
  active: boolean;
  payments: number;
};

const ICON: Record<string, typeof Landmark> = {
  bank_transfer: Landmark,
  card: CreditCard,
  cash: Banknote,
  cheque: ReceiptText,
  paypal: Wallet,
  stripe: Zap,
};

const COPY: Record<string, { noun: string; provider: string; providerHint: string; hint: string }> = {
  bank_transfer: {
    noun: "bank account",
    provider: "Bank",
    providerHint: "e.g. Barclays (optional)",
    hint: "The accounts clients pay into. Each bank transfer names one, and Payments shows what each received.",
  },
  card: {
    noun: "card account",
    provider: "Provider",
    providerHint: "e.g. Teya, Dojo",
    hint: "Card terminals or merchant accounts that take card payments.",
  },
};

const field = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent";

/** The six fixed payment methods; bank transfer and card list and edit their accounts. */
export function PaymentMethodsManager({ accounts }: { accounts: Account[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      {PAYMENT_METHODS.map((m) => {
        const Icon = ICON[m.value] ?? Wallet;
        const mine = accounts.filter((a) => a.method === m.value);
        return (
          <section
            key={m.value}
            className={`rounded-xl border border-line bg-card p-5 ${isAccountMethod(m.value) ? "lg:row-span-2" : ""}`}
          >
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-cream text-ink">
                <Icon size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-ink">{m.label}</h2>
                <p className="flex items-center gap-1 text-xs text-ink-mute">
                  <Lock size={11} aria-hidden /> Built-in method
                </p>
              </div>
            </div>
            {isAccountMethod(m.value) ? (
              <AccountList method={m.value} accounts={mine} />
            ) : (
              <p className="mt-3 text-sm text-ink-soft">Always available when recording a payment. No accounts to set up.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function AccountList({ method, accounts }: { method: "bank_transfer" | "card"; accounts: Account[] }) {
  const router = useRouter();
  const copy = COPY[method];
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", provider: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const active = accounts.filter((a) => a.active);
  const archived = accounts.filter((a) => !a.active);

  async function run(action: () => Promise<AccountActionResult>, after?: () => void) {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (!result.ok) {
      setError(result.message ?? "Could not save.");
      return;
    }
    after?.();
    router.refresh();
  }

  const startAdd = () => {
    setEditing(null);
    setDraft({ name: "", provider: "" });
    setError(null);
    setAdding(true);
  };

  const form = (onSave: () => void, onCancel: () => void, saveLabel: string) => (
    <form
      className="mt-2 grid grid-cols-1 gap-2 rounded-lg border border-line bg-cream/50 p-3 sm:grid-cols-[minmax(0,1fr)_150px]"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
    >
      <label className="block">
        <span className="mb-1 block text-[12px] text-ink-soft">Account name</span>
        <input
          autoFocus
          value={draft.name}
          placeholder={method === "card" ? "Moving London Removals" : "ACD Removals"}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          className={field}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[12px] text-ink-soft">{copy.provider}</span>
        <input
          value={draft.provider}
          placeholder={copy.providerHint}
          onChange={(e) => setDraft({ ...draft, provider: e.target.value })}
          className={field}
        />
      </label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-cream"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending || !draft.name.trim()}
          className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Saving…" : saveLabel}
        </button>
      </div>
    </form>
  );

  const iconButton = "grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-cream hover:text-ink disabled:opacity-30";

  return (
    <div className="mt-4">
      <p className="text-sm text-ink-soft">{copy.hint}</p>
      <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
        {active.length === 0 ? (
          <li className="px-3 py-3 text-sm text-ink-mute">No {copy.noun}s yet.</li>
        ) : null}
        {active.map((a, i) =>
          editing === a.id ? (
            <li key={a.id} className="p-2">
              {form(
                () => void run(() => renamePaymentAccount(a.id, draft), () => setEditing(null)),
                () => setEditing(null),
                "Save",
              )}
            </li>
          ) : (
            <li key={a.id} className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{accountLabel(a)}</p>
                <p className="text-xs text-ink-mute">
                  {a.payments} payment{a.payments === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Move ${a.name} up`}
                disabled={pending || i === 0}
                onClick={() => void run(() => movePaymentAccount(a.id, "up"))}
                className={iconButton}
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                aria-label={`Move ${a.name} down`}
                disabled={pending || i === active.length - 1}
                onClick={() => void run(() => movePaymentAccount(a.id, "down"))}
                className={iconButton}
              >
                <ArrowDown size={15} />
              </button>
              <button
                type="button"
                aria-label={`Rename ${a.name}`}
                disabled={pending}
                onClick={() => {
                  setAdding(false);
                  setError(null);
                  setDraft({ name: a.name, provider: a.provider });
                  setEditing(a.id);
                }}
                className={iconButton}
              >
                <Pencil size={15} />
              </button>
              {a.payments > 0 ? (
                <button
                  type="button"
                  aria-label={`Archive ${a.name}`}
                  title="Archive: it leaves the payment form but keeps its payments"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(`Archive ${accountLabel(a)}? Its ${a.payments} payments stay as they are.`)) {
                      void run(() => setPaymentAccountActive(a.id, false));
                    }
                  }}
                  className={iconButton}
                >
                  <Archive size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete ${a.name}`}
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(`Delete ${accountLabel(a)}?`)) void run(() => deletePaymentAccount(a.id));
                  }}
                  className={`${iconButton} hover:bg-rose-50 hover:text-rose-700`}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ),
        )}
      </ul>

      {adding ? (
        form(
          () =>
            void run(
              () => addPaymentAccount({ method, ...draft }),
              () => {
                setAdding(false);
                setDraft({ name: "", provider: "" });
              },
            ),
          () => setAdding(false),
          `Add ${copy.noun}`,
        )
      ) : (
        <button
          type="button"
          onClick={startAdd}
          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-cream"
        >
          <Plus size={15} aria-hidden />
          Add {copy.noun}
        </button>
      )}
      {error ? <p className="mt-2 text-sm font-semibold text-rose-700">{error}</p> : null}

      {archived.length ? (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-mute">Archived</p>
          <ul className="mt-1.5 space-y-1">
            {archived.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm text-ink-soft">
                <span className="min-w-0 flex-1 truncate">
                  {accountLabel(a)} · {a.payments} payment{a.payments === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  aria-label={`Restore ${a.name}`}
                  disabled={pending}
                  onClick={() => void run(() => setPaymentAccountActive(a.id, true))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline"
                >
                  <ArchiveRestore size={13} aria-hidden /> Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
