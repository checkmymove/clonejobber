// Integration test for jobs, invoices and payments against Postgres.
// Deposit on a quote → job → invoice applies the deposit → partial and full payments →
// delete payment → close / bad debt / re-open / void. Runs in one transaction, rolled back.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import {
  changeInvoiceStatus,
  changeQuoteStatus,
  convertCompletedJobToInvoice,
  persistInvoice,
  persistJob,
  updateInvoiceLines,
  persistQuote,
  updateJobDocument,
} from "../.testbuild/funnel/engine.js";
import { deletePayment, recordPayment, updatePaymentDetails } from "../.testbuild/payments/engine.js";
import {
  closeInvoiceWithoutPayment,
  markInvoiceBadDebt,
  reopenInvoice,
  voidInvoice,
} from "../.testbuild/invoices/lifecycle.js";
import { closeJob, reopenJob, setVisitDone } from "../.testbuild/jobs/lifecycle.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of readFileSync(join(root, ".env"), "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)=(.*)\s*$/);
  if (m && !process.env[m[1]]) {
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}

const url = process.env.DATABASE_URL || process.env.DIRECT_URL;
if (!url) {
  console.error("Missing DATABASE_URL / DIRECT_URL");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1 });
let passed = 0;
const check = (name, cond) => {
  if (!cond) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ok: ${name}`);
};

const invoiceRow = (tx, id) =>
  tx`select status, total, balance, paid_at, closed_at, bad_debt_amount from invoices where id = ${id}`.then(
    (r) => r[0],
  );

try {
  await sql.begin(async (tx) => {
    const [company] = await tx`select * from companies where slug = 'moving-london' limit 1`;
    const [client] = await tx`
      insert into clients (company_id, first_name, last_name, email, phone)
      values (${company.id}, 'Payments', 'Test', 'payments.test@example.co.uk', '+44 7700 000088')
      returning id`;
    // Finance › Payment methods: a bank account and a card account of the company.
    const [bank] = await tx`
      insert into payment_accounts (company_id, method, name, sort)
      values (${company.id}, 'bank_transfer', 'Integration Test Bank', 99) returning id`;
    const [cardAccount] = await tx`
      insert into payment_accounts (company_id, method, name, provider, sort)
      values (${company.id}, 'card', 'Integration Test Card', 'Teya', 99) returning id`;

    const quote = await persistQuote(tx, company.id, {
      clientId: client.id,
      title: "Flat move",
      message: "",
      notes: "",
      validUntil: "2026-11-02",
      moveTime: "9:00 AM",
      discount: "20",
      deposit: "50",
      lines: [{ name: "Van + 2", qty: "3", unitPrice: "100" }],
    });
    check("quote with discount and deposit", quote.ok);

    const deposit = await recordPayment(tx, company.id, {
      clientId: client.id,
      kind: "deposit",
      method: "bank_transfer",
      accountId: bank.id,
      paidOn: "2026-10-14",
      reference: "DEP-1",
      details: "",
      quoteId: quote.id,
      amount: "50",
      allocations: [],
    });
    check("deposit recorded on the quote", deposit.ok);
    const [dep] = await tx`select kind, amount, details, account_id from payments where id = ${deposit.id}`;
    check("deposit stored in pence with default details", dep.amount === 5000 && dep.details.startsWith("Payment applied to Quote"));
    check("bank transfer keeps its bank account", dep.account_id === bank.id);

    const depositBase = {
      clientId: client.id, kind: "deposit", paidOn: "2026-10-14", reference: "", details: "",
      quoteId: quote.id, amount: "1", allocations: [],
    };
    const noAccount = await recordPayment(tx, company.id, { ...depositBase, method: "bank_transfer" });
    check("bank transfer without an account is refused while accounts exist", !noAccount.ok && noAccount.errors?.accountId);
    const wrongMethod = await recordPayment(tx, company.id, { ...depositBase, method: "bank_transfer", accountId: cardAccount.id });
    check("a card account cannot take a bank transfer", !wrongMethod.ok);
    const cashWithAccount = await recordPayment(tx, company.id, { ...depositBase, method: "cash", accountId: bank.id });
    check("cash names no account", !cashWithAccount.ok);
    const stripe = await recordPayment(tx, company.id, { ...depositBase, method: "stripe" });
    check("Stripe is a payment method", stripe.ok);
    await deletePayment(tx, company.id, stripe.id);

    await tx`update payment_accounts set active = false where id = ${bank.id}`;
    const archivedNew = await recordPayment(tx, company.id, { ...depositBase, method: "bank_transfer", accountId: bank.id });
    check("an archived account takes no new payment", !archivedNew.ok);
    const keepArchived = await updatePaymentDetails(tx, company.id, deposit.id, {
      method: "bank_transfer", accountId: bank.id, paidOn: "2026-10-14", reference: "DEP-1", details: dep.details,
    });
    check("a payment keeps its archived account when edited", keepArchived.ok);
    await tx`update payment_accounts set active = true where id = ${bank.id}`;
    const toCash = await updatePaymentDetails(tx, company.id, deposit.id, {
      method: "cash", accountId: null, paidOn: "2026-10-14", reference: "DEP-1", details: dep.details,
    });
    const [depCash] = await tx`select method, account_id from payments where id = ${deposit.id}`;
    check("changing to cash clears the account", toCash.ok && depCash.method === "cash" && depCash.account_id === null);
    await updatePaymentDetails(tx, company.id, deposit.id, {
      method: "bank_transfer", accountId: bank.id, paidOn: "2026-10-14", reference: "DEP-1", details: dep.details,
    });

    await changeQuoteStatus(tx, quote.id, "sent");
    const approved = await changeQuoteStatus(tx, quote.id, "approved");
    check("quote approved", approved.ok);
    // The job is made from the quote on /servicos/novo?quoteId=…, prefilled with its lines,
    // discount and tax (getJobPrefillFromQuote); the deposit stays on the quote.
    const [q] = await tx`select discount, tax, deposit from quotes where id = ${quote.id}`;
    check("quote keeps the required deposit", q.deposit === 5000);
    const made = await persistJob(tx, company.id, {
      clientId: client.id,
      quoteId: quote.id,
      title: "Flat move",
      notes: "",
      remindInvoice: true,
      discount: (q.discount / 100).toFixed(2),
      tax: (q.tax / 100).toFixed(2),
      visits: [],
      lines: [{ name: "Van + 2", qty: "3", unitPrice: "100" }],
    });
    check("job created from the quote", made.ok);
    const [job] = await tx`select id, total, discount, quote_id from jobs where id = ${made.id}`;
    check("job carries the quote discount", job.discount === 2000 && job.total === 28000);
    check("job points at the quote, so its totals show the deposit", job.quote_id === quote.id);
    const [free] = await tx`
      select coalesce(sum(p.amount - coalesce((select sum(a.amount) from payment_allocations a where a.payment_id = p.id), 0)), 0)::int as free
      from payments p where p.quote_id = ${quote.id} and p.kind = 'deposit'`;
    check("new invoice form sees the collected deposit before saving", free.free === 5000);

    // Jobs start without a visit; schedule one as the job page does.
    const [visit] = await tx`
      insert into job_visits (job_id, visit_date, anytime) values (${job.id}, '2026-10-20', true) returning id`;
    await setVisitDone(tx, company.id, visit.id, true);
    const edited = await updateJobDocument(tx, company.id, job.id, {
      clientId: client.id,
      quoteId: quote.id,
      title: "Flat move",
      notes: "",
      remindInvoice: true,
      discount: "20",
      tax: "",
      visits: [
        { id: visit.id, title: "", date: "2026-11-02", later: false, start: "09:00", end: "", anytime: false, assignee: "", instructions: "" },
      ],
      lines: [{ name: "Van + 2", qty: "3", unitPrice: "100" }],
    });
    const [kept] = await tx`select id, status from job_visits where job_id = ${job.id}`;
    check("editing a job keeps the visit and its completion", edited.ok && kept.id === visit.id && kept.status === "done");

    const closed = await closeJob(tx, company.id, job.id);
    const [closedJob] = await tx`select status, closed_at from jobs where id = ${job.id}`;
    check("job closed", closed.ok && closedJob.status === "done" && closedJob.closed_at);
    const reopened = await reopenJob(tx, company.id, job.id);
    const [openJob] = await tx`select status, closed_at from jobs where id = ${job.id}`;
    check("job re-opened", reopened.ok && openJob.status === "scheduled" && !openJob.closed_at);

    const invoice = await convertCompletedJobToInvoice(tx, company.id, job.id);
    check("open job can be invoiced", invoice.ok);
    let inv = await invoiceRow(tx, invoice.id);
    check("invoice total keeps the discount", inv.total === 28000);
    check("quote deposit applied to the invoice", inv.balance === 23000 && inv.status === "draft");

    await changeInvoiceStatus(tx, invoice.id, "sent");
    const tooMuch = await recordPayment(tx, company.id, {
      clientId: client.id,
      kind: "payment",
      method: "cash",
      paidOn: "2026-10-15",
      reference: "",
      details: "",
      allocations: [{ invoiceId: invoice.id, amount: "500" }],
    });
    check("payment above the balance is refused", !tooMuch.ok);

    const part = await recordPayment(tx, company.id, {
      clientId: client.id,
      kind: "payment",
      method: "card",
      accountId: cardAccount.id,
      paidOn: "2026-10-15",
      reference: "",
      details: "",
      allocations: [{ invoiceId: invoice.id, amount: "100" }],
    });
    inv = await invoiceRow(tx, invoice.id);
    check("partial payment leaves the invoice open", part.ok && inv.status === "sent" && inv.balance === 13000);

    const rest = await recordPayment(tx, company.id, {
      clientId: client.id,
      kind: "payment",
      method: "bank_transfer",
      accountId: bank.id,
      paidOn: "2026-10-16",
      reference: "TRF",
      details: "",
      allocations: [{ invoiceId: invoice.id, amount: "130" }],
    });
    inv = await invoiceRow(tx, invoice.id);
    check("full payment marks the invoice paid", rest.ok && inv.status === "paid" && inv.balance === 0 && inv.paid_at);
    const [reminder] = await tx`select status from schedule_reminders where invoice_id = ${invoice.id}`;
    check("paid invoice completes its reminder", reminder?.status === "done");

    const voidPaid = await voidInvoice(tx, company.id, invoice.id);
    check("an invoice with payments cannot be voided", !voidPaid.ok);

    const removed = await deletePayment(tx, company.id, rest.id);
    inv = await invoiceRow(tx, invoice.id);
    check("deleting a payment re-opens the balance", removed.ok && inv.status === "sent" && inv.balance === 13000 && !inv.paid_at);

    const bad = await markInvoiceBadDebt(tx, company.id, invoice.id);
    inv = await invoiceRow(tx, invoice.id);
    check("bad debt writes off the balance", bad.ok && inv.status === "bad_debt" && inv.balance === 0 && inv.bad_debt_amount === 13000);

    const back = await reopenInvoice(tx, company.id, invoice.id);
    inv = await invoiceRow(tx, invoice.id);
    check("re-opened bad debt gets its balance back", back.ok && inv.status === "sent" && inv.balance === 13000);

    const closedInv = await closeInvoiceWithoutPayment(tx, company.id, invoice.id);
    inv = await invoiceRow(tx, invoice.id);
    check("close without payment is Paid with the balance kept", closedInv.ok && inv.status === "paid" && inv.closed_at && inv.balance === 13000);

    const direct = await persistJob(tx, company.id, {
      clientId: client.id,
      title: "Survey",
      notes: "",
      remindInvoice: false,
      visits: [{ title: "", date: "2026-10-20", later: false, start: "", end: "", anytime: true, assignee: "", instructions: "" }],
      lines: [{ name: "Survey", qty: "1", unitPrice: "40" }],
    });
    const directInv = await convertCompletedJobToInvoice(tx, company.id, direct.id);
    const voided = await voidInvoice(tx, company.id, directInv.id);
    inv = await invoiceRow(tx, directInv.id);
    check("an unpaid invoice can be voided", voided.ok && inv.status === "cancelled" && inv.balance === 0);


    // ── Money already collected always comes off what the client is charged ──
    const [c2] = await tx`
      insert into clients (company_id, first_name, last_name, email, phone)
      values (${company.id}, 'Deposit', 'Math', 'deposit.math@example.co.uk', '+44 7700 000089')
      returning id`;
    const newQuote = (deposit) =>
      persistQuote(tx, company.id, {
        clientId: c2.id, title: "Move", message: "", notes: "", validUntil: "2026-11-02", moveTime: "",
        discount: "", deposit, lines: [{ name: "Van", qty: "1", unitPrice: "300" }],
      });
    const takeDeposit = (quoteId, amount) =>
      recordPayment(tx, company.id, {
        clientId: c2.id, kind: "deposit", method: "cash", paidOn: "2026-10-14", reference: "", details: "",
        quoteId, amount, allocations: [],
      });
    const quoteInvoice = (quoteId, price) =>
      persistInvoice(tx, company.id, {
        clientId: c2.id, quoteId, subject: "Move", message: "", notes: "", paymentTerms: "due_on_receipt",
        lines: [{ name: "Van", qty: "1", unitPrice: price }],
      });
    const freeOf = async (paymentId) =>
      (await tx`select amount - coalesce((select sum(amount) from payment_allocations where payment_id = ${paymentId}), 0) as free
                from payments where id = ${paymentId}`).map((r) => Number(r.free))[0];

    // Deposit bigger than the first invoice total: capped, then filled when the total grows.
    const qa = await newQuote("400");
    const da = await takeDeposit(qa.id, "400");
    const ia = await quoteInvoice(qa.id, "300");
    inv = await invoiceRow(tx, ia.id);
    check("deposit above the total only covers the total", inv.balance === 0 && (await freeOf(da.id)) === 10000);
    await updateInvoiceLines(tx, company.id, ia.id, [{ name: "Van", qty: "1", unitPrice: "500" }]);
    inv = await invoiceRow(tx, ia.id);
    check("raised total takes the rest of the deposit", inv.total === 50000 && inv.balance === 10000 && (await freeOf(da.id)) === 0);

    // Total lowered below the deposit: the extra deposit goes back, nothing is lost.
    await updateInvoiceLines(tx, company.id, ia.id, [{ name: "Van", qty: "1", unitPrice: "250" }]);
    inv = await invoiceRow(tx, ia.id);
    check("lowered total gives the extra deposit back", inv.total === 25000 && inv.balance === 0 && (await freeOf(da.id)) === 15000);

    // Total can't go under a real payment already received.
    await updateInvoiceLines(tx, company.id, ia.id, [{ name: "Van", qty: "1", unitPrice: "600" }]);
    const paidA = await recordPayment(tx, company.id, {
      clientId: c2.id, kind: "payment", method: "cash", paidOn: "2026-10-15", reference: "", details: "",
      allocations: [{ invoiceId: ia.id, amount: "100" }],
    });
    inv = await invoiceRow(tx, ia.id);
    check("deposit and payment both off the balance", paidA.ok && inv.balance === 60000 - 40000 - 10000);
    const under = await updateInvoiceLines(tx, company.id, ia.id, [{ name: "Van", qty: "1", unitPrice: "50" }]);
    check("total below a payment received is refused", !under.ok);

    // Deposit taken after the invoice exists (invoice linked to the quote directly).
    const qb = await newQuote("");
    const ib = await quoteInvoice(qb.id, "300");
    await takeDeposit(qb.id, "120");
    inv = await invoiceRow(tx, ib.id);
    check("deposit taken later comes off the existing invoice", inv.balance === 18000);

    // Voiding an invoice with only a deposit on it frees the deposit.
    const voidB = await voidInvoice(tx, company.id, ib.id);
    const [depB] = await tx`select id from payments where quote_id = ${qb.id}`;
    check("invoice with only a deposit can be voided and the deposit is free", voidB.ok && (await freeOf(depB.id)) === 12000);

    // Invoice with no quote: takes the client's deposit on a quote that has no job or invoice.
    const qc = await newQuote("80");
    const dc = await takeDeposit(qc.id, "80");
    const ic = await persistInvoice(tx, company.id, {
      clientId: c2.id, subject: "Extra", message: "", notes: "", paymentTerms: "due_on_receipt",
      lines: [{ name: "Boxes", qty: "1", unitPrice: "200" }],
    });
    inv = await invoiceRow(tx, ic.id);
    check(
      "invoice without a quote takes the client's loose deposits, the voided invoice's one included",
      inv.balance === 20000 - 12000 - 8000 && (await freeOf(dc.id)) === 0 && (await freeOf(depB.id)) === 0,
    );

    throw new Error("__rollback__");
  });
} catch (e) {
  if (e.message !== "__rollback__") {
    console.error(e);
    process.exit(1);
  }
}

await sql.end();
console.log(`payments: ${passed} checks passed (rolled back)`);
