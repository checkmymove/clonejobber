/** Payment vocabulary shared by server and client code (Jobber "Create a payment record"). */

// The seven fixed methods, in Finance › Payment methods order. Bank transfer and card also
// carry the account the money went to (see PaymentAccount).
export const PAYMENT_METHODS = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "card", label: "Credit/debit card" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "paypal", label: "PayPal" },
  { value: "stripe", label: "Stripe" },
  { value: "payment_link", label: "Payment link" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

/** Methods whose payments name an account: one of the business's banks or card terminals. */
export const ACCOUNT_METHODS = ["bank_transfer", "card"] as const;
export type AccountMethod = (typeof ACCOUNT_METHODS)[number];

export function isAccountMethod(value: string): value is AccountMethod {
  return (ACCOUNT_METHODS as readonly string[]).includes(value);
}

/** "Bank account" or "Card account": label of the account field for a method. */
export function accountFieldLabel(method: string): string {
  return method === "card" ? "Card account" : "Bank account";
}

export type PaymentAccount = {
  id: string;
  method: AccountMethod;
  name: string;
  provider: string;
  active: boolean;
};

/** "Moving London Removals (Teya)". */
export function accountLabel(account: { name: string; provider: string }): string {
  return account.provider ? `${account.name} (${account.provider})` : account.name;
}

export function paymentMethodLabel(value: string, account?: { name: string; provider: string } | null): string {
  const method = PAYMENT_METHODS.find((m) => m.value === value)?.label ?? (value === "other" ? "Other" : value);
  return account ? `${method} · ${accountLabel(account)}` : method;
}

export function isPaymentMethod(value: string): value is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.value === value);
}

/**
 * Checks the account of a payment (pure part; the database checks it belongs to the company).
 * A bank transfer or card payment names one when the business has accounts for that method;
 * other methods never do.
 */
export function accountError(method: string, accountId: string | null | undefined, available: number): string | null {
  if (!isAccountMethod(method)) return accountId ? "Only bank transfer and card payments have an account" : null;
  if (!accountId && available > 0) return `Choose the ${accountFieldLabel(method).toLowerCase()}`;
  return null;
}

export const PAYMENT_KIND_LABEL: Record<string, string> = {
  payment: "Payment",
  deposit: "Deposit",
  refund: "Refund",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  succeeded: "Succeeded",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

/** Default text of the Details field, as Jobber writes it. */
export function paymentDetailsText(documents: string[]): string {
  if (!documents.length) return "";
  return `Payment applied to ${documents.join(", ")}`;
}
