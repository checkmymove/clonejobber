// Expenses: categories, payment methods and form validation. Pure: client-safe and testable.

export const EXPENSE_CATEGORIES = [
  { key: "fuel", label: "Fuel" },
  { key: "van_hire", label: "Van hire" },
  { key: "materials", label: "Packing materials" },
  { key: "food", label: "Food & meals" },
  { key: "equipment", label: "Equipment" },
  { key: "tolls_parking", label: "Tolls & parking" },
  { key: "insurance", label: "Insurance" },
  { key: "marketing", label: "Marketing" },
  { key: "subcontractors", label: "Subcontractors" },
  { key: "office", label: "Office & software" },
  { key: "rent", label: "Rent & storage" },
  { key: "vehicle_finance", label: "Vehicle lease & tax" },
  { key: "utilities", label: "Utilities & phone" },
  { key: "other", label: "Other" },
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["key"];

export const EXPENSE_METHODS = [
  { key: "card", label: "Card" },
  { key: "bank_transfer", label: "Bank transfer" },
  { key: "direct_debit", label: "Direct debit" },
  { key: "cash", label: "Cash" },
  { key: "other", label: "Other" },
] as const;

export type ExpenseMethod = (typeof EXPENSE_METHODS)[number]["key"];

/**
 * Categories that are fixed costs of running the business (paid whatever the work), so a new
 * expense in one of them starts ticked as fixed. The tick is the expense's own, not the category's.
 */
export const FIXED_CATEGORIES: readonly string[] = ["rent", "vehicle_finance", "insurance", "utilities", "office"];

export function isFixedCategory(key: string): boolean {
  return FIXED_CATEGORIES.includes(key);
}

/** Finance › Expenses splits spending in three: fixed costs, labour (timesheets) and the rest. */
export const EXPENSE_TYPES = [
  { key: "fixed", label: "Fixed", dot: "bg-violet-500" },
  { key: "labour", label: "Labour", dot: "bg-sky-500" },
  { key: "others", label: "Others", dot: "bg-amber-500" },
] as const;

export type ExpenseType = (typeof EXPENSE_TYPES)[number]["key"];

export function categoryLabel(key: string): string {
  return EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}

export function methodLabel(key: string): string {
  return EXPENSE_METHODS.find((m) => m.key === key)?.label ?? key;
}

export type ExpenseInput = {
  spentOn: string;
  category: string;
  description: string;
  vendor: string;
  amount: string;
  paymentMethod: string;
  jobId: string;
  /** Fixed cost of the business. Left out (job page), an edit keeps the expense's own value. */
  fixed?: boolean;
  /**
   * Team member who paid it out of pocket, reimbursed with their payroll ("" = the business).
   * Left out, an edit keeps the expense's own value.
   */
  memberId?: string;
};

export type ParsedExpense = {
  spentOn: string;
  category: ExpenseCategory;
  description: string;
  vendor: string;
  /** Pence. */
  amount: number;
  paymentMethod: ExpenseMethod;
  jobId: string | null;
  /** Null: keep what the expense has (new ones: not fixed). */
  fixed: boolean | null;
  /** Undefined: keep what the expense has; null: paid by the business. */
  memberId: string | null | undefined;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Checks the expense form; amounts are typed in pounds ("£42.50") and stored in pence. */
export function validateExpense(
  input: ExpenseInput,
): { ok: true; value: ParsedExpense } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!validDate(input.spentOn.trim())) errors.spentOn = "Choose a valid date";
  if (!EXPENSE_CATEGORIES.some((c) => c.key === input.category)) errors.category = "Choose a category";
  if (!EXPENSE_METHODS.some((m) => m.key === input.paymentMethod)) errors.paymentMethod = "Choose how it was paid";
  const raw = input.amount.trim().replace(/^£/, "").replace(/,/g, "");
  const amount = /^\d{1,7}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) errors.amount = "Enter an amount in pounds, e.g. 42.50";
  if (input.description.trim().length > 300) errors.description = "Description is too long";
  if (input.vendor.trim().length > 120) errors.vendor = "Supplier is too long";
  const jobId = input.jobId.trim();
  if (jobId && !UUID.test(jobId)) errors.jobId = "Choose a job from the list";
  const memberId = input.memberId?.trim();
  if (memberId && !UUID.test(memberId)) errors.memberId = "Choose a team member";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      spentOn: input.spentOn.trim(),
      category: input.category as ExpenseCategory,
      description: input.description.trim(),
      vendor: input.vendor.trim(),
      amount,
      paymentMethod: input.paymentMethod as ExpenseMethod,
      jobId: jobId || null,
      fixed: typeof input.fixed === "boolean" ? input.fixed : null,
      memberId: input.memberId === undefined ? undefined : memberId || null,
    },
  };
}
