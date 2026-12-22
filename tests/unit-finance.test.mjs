import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { daysBetween, previousBounds, rangeBounds, rangeLabel } from "../.testbuild/finance/ranges.js";
import {
  PAYMENT_METHODS,
  accountError,
  accountLabel,
  isAccountMethod,
  paymentMethodLabel,
} from "../.testbuild/payments/constants.js";
import { isFixedCategory, validateExpense } from "../.testbuild/expenses/constants.js";

const today = "2026-12-17"; // a Thursday

describe("finance date ranges (Jobber Payouts presets)", () => {
  it("calendar presets", () => {
    assert.deepEqual(rangeBounds("last_week", today), ["2026-12-07", "2026-12-13"]);
    assert.deepEqual(rangeBounds("30d", today), ["2026-11-18", "2026-12-17"]);
    assert.deepEqual(rangeBounds("last_month", today), ["2026-11-01", "2026-11-30"]);
    assert.deepEqual(rangeBounds("month", today), ["2026-12-01", "2026-12-31"]);
    assert.deepEqual(rangeBounds("year", today), ["2026-01-01", "2026-12-31"]);
    assert.deepEqual(rangeBounds("12m", today), ["2026-01-01", "2026-12-17"]);
    assert.deepEqual(rangeBounds("12m", "2026-03-05"), ["2025-04-01", "2026-03-05"]);
    assert.deepEqual(rangeBounds("last_month", "2026-01-10"), ["2025-12-01", "2025-12-31"]);
    assert.equal(rangeBounds("", today), null);
    assert.equal(rangeBounds("nonsense", today), null);
  });
  it("Timesheets presets: today, yesterday, last 7 and 14 days", () => {
    assert.deepEqual(rangeBounds("today", today), [today, today]);
    assert.deepEqual(rangeBounds("yesterday", "2026-12-01"), ["2026-11-30", "2026-11-30"]);
    assert.deepEqual(rangeBounds("7d", today), ["2026-12-11", "2026-12-17"]);
    assert.deepEqual(rangeBounds("14d", today), ["2026-12-04", "2026-12-17"]);
    assert.equal(rangeLabel("14d"), "Last 14 days");
    assert.equal(rangeLabel("yesterday"), "Yesterday");
    assert.deepEqual(daysBetween("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    assert.deepEqual(daysBetween("2026-12-02", "2026-12-01"), []);
  });
  it("last week from a Monday and a Sunday", () => {
    assert.deepEqual(rangeBounds("last_week", "2026-12-14"), ["2026-12-07", "2026-12-13"]);
    assert.deepEqual(rangeBounds("last_week", "2026-12-20"), ["2026-12-07", "2026-12-13"]);
  });
  it("custom range: open ends, swapped ends, bad dates", () => {
    assert.deepEqual(rangeBounds("custom", today, { from: "2026-12-01", to: "2026-12-10" }), ["2026-12-01", "2026-12-10"]);
    assert.deepEqual(rangeBounds("custom", today, { from: "2026-12-10", to: "2026-12-01" }), ["2026-12-01", "2026-12-10"]);
    assert.deepEqual(rangeBounds("custom", today, { from: "2026-12-01" }), ["2026-12-01", "2999-12-31"]);
    assert.equal(rangeBounds("custom", today, { from: "2026-02-30" }), null);
    assert.equal(rangeLabel("custom", { from: "2026-12-01", to: "2026-12-10" }), "1 Dec 2026 – 10 Dec 2026");
    assert.equal(rangeLabel("12m"), "Last 12 months");
    assert.equal(rangeLabel(undefined), "All");
  });
  it("previous period has the same length", () => {
    assert.deepEqual(previousBounds(["2026-11-18", "2026-12-17"]), ["2026-10-19", "2026-11-17"]);
    assert.deepEqual(previousBounds(["2026-12-01", "2026-12-31"]), ["2026-10-31", "2026-11-30"]);
  });
});

describe("payment methods and accounts", () => {
  it("seven fixed methods, Stripe and Payment link included and Other gone", () => {
    assert.deepEqual(
      PAYMENT_METHODS.map((m) => m.value),
      ["bank_transfer", "card", "cash", "cheque", "paypal", "stripe", "payment_link"],
    );
    assert.equal(paymentMethodLabel("other"), "Other");
  });
  it("only bank transfer and card have accounts", () => {
    assert.ok(isAccountMethod("bank_transfer") && isAccountMethod("card"));
    assert.ok(!isAccountMethod("cash") && !isAccountMethod("stripe"));
  });
  it("account required while the method has accounts", () => {
    assert.equal(accountError("bank_transfer", null, 3), "Choose the bank account");
    assert.equal(accountError("card", "", 2), "Choose the card account");
    assert.equal(accountError("bank_transfer", null, 0), null);
    assert.equal(accountError("bank_transfer", "x", 3), null);
    assert.ok(accountError("cash", "x", 0));
    assert.equal(accountError("cash", null, 0), null);
  });
  it("labels", () => {
    assert.equal(accountLabel({ name: "Moving London Removals", provider: "Teya" }), "Moving London Removals (Teya)");
    assert.equal(paymentMethodLabel("bank_transfer", { name: "ACD Removals", provider: "" }), "Bank transfer · ACD Removals");
  });
});

describe("fixed expenses", () => {
  const base = {
    spentOn: "2026-12-01", category: "rent", description: "Storage unit", vendor: "", amount: "450",
    paymentMethod: "direct_debit", jobId: "",
  };
  it("fixed categories and direct debit", () => {
    assert.ok(isFixedCategory("rent") && isFixedCategory("insurance"));
    assert.ok(!isFixedCategory("materials"));
    const r = validateExpense({ ...base, fixed: true });
    assert.equal(r.ok, true);
    assert.equal(r.value.fixed, true);
    assert.equal(r.value.paymentMethod, "direct_debit");
  });
  it("leaving fixed out keeps the expense's own value", () => {
    assert.equal(validateExpense(base).value.fixed, null);
    assert.equal(validateExpense({ ...base, fixed: false }).value.fixed, false);
  });
});
