// Integration test for the field app (0036-0038) against Postgres: exact stop time next to the
// paid half hours, what completing a visit does to the job, signature and notes rules.
// Runs in one transaction, rolled back.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { persistJob } from "../.testbuild/funnel/engine.js";
import { completeVisit } from "../.testbuild/jobs/complete.js";
import { createLogin, findLogin, setLoginPassword, syncLogin } from "../.testbuild/auth/logins.js";
import { startClock, stopClock } from "../.testbuild/team/clock.js";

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
const fails = async (tx, work) => {
  try {
    await tx.savepoint(work);
    return false;
  } catch {
    return true;
  }
};

try {
  await sql.begin(async (tx) => {
    const [company] = await tx`select id from companies where slug = 'moving-london' limit 1`;
    const [member] = await tx`select id from team_members where company_id = ${company.id} and active and role = 'user' order by sort limit 1`;
    const [client] = await tx`
      insert into clients (company_id, first_name, last_name, email, phone)
      values (${company.id}, 'Field', 'Test', 'field.test@example.co.uk', '+44 7700 000078') returning id`;
    const visit = (date) => ({ title: "", date, later: false, start: "09:00", end: "15:00", anytime: false, assignee: "", instructions: "" });
    const newJob = async (...dates) => {
      const job = await persistJob(tx, company.id, {
        clientId: client.id, title: "Removal", notes: "", remindInvoice: false,
        visits: dates.map(visit), lines: [{ name: "Van + 2", qty: "1", unitPrice: "80" }],
      });
      const visits = await tx`select id from job_visits where job_id = ${job.id} order by visit_date`;
      return { id: job.id, visits: visits.map((v) => v.id) };
    };
    const status = async (id) => (await tx`select status from jobs where id = ${id}`)[0].status;

    // Clock: 33 minutes worked pay half an hour, and the real time is kept.
    const one = await newJob("2026-10-29");
    await stopClock(tx, company.id, member.id);
    await startClock(tx, { companyId: company.id, memberId: member.id, jobId: one.id, visitId: one.visits[0] });
    check("starting on a visit assigns the person", (await tx`select 1 from job_visit_members where visit_id = ${one.visits[0]} and member_id = ${member.id}`).length === 1);
    await tx`update time_entries set started_at = now() - interval '33 minutes' where member_id = ${member.id} and ended_at is null`;
    await stopClock(tx, company.id, member.id);
    const [entry] = await tx`
      select id, extract(epoch from (ended_at - started_at))::int as paid, extract(epoch from (stopped_at - started_at))::int as exact
      from time_entries where visit_id = ${one.visits[0]}`;
    check("pay stays on the half hour", entry.paid === 1800);
    check("the exact stop is kept", entry.exact === 1980);
    await tx`update time_entries set ended_at = started_at + interval '2 hours' where id = ${entry.id}`;
    check("a correction by hand replaces the exact stop", (await tx`select stopped_at from time_entries where id = ${entry.id}`)[0].stopped_at === null);

    // Completion.
    await startClock(tx, { companyId: company.id, memberId: member.id, jobId: one.id, visitId: one.visits[0] });
    const kept = await completeVisit(tx, company.id, one.visits[0], "keep");
    check("the crew's completion leaves the job open", !kept.jobClosed && (await status(one.id)) !== "done");
    check("completing stops the visit's clock", (await tx`select 1 from time_entries where visit_id = ${one.visits[0]} and ended_at is null`).length === 0);
    const two = await newJob("2026-10-29", "2026-10-30");
    check("a first visit done keeps the job open", !(await completeVisit(tx, company.id, two.visits[0], "done")).jobClosed);
    check("the last visit done closes it", (await completeVisit(tx, company.id, two.visits[1], "done")).jobClosed && (await status(two.id)) === "done");
    const three = await newJob("2026-10-29");
    const invoiced = await completeVisit(tx, company.id, three.visits[0], "invoice");
    check("invoice now creates the invoice and closes the job", Boolean(invoiced.invoiceId) && invoiced.jobClosed);
    check("another company can't complete it", await fails(tx, (sp) => completeVisit(sp, crypto.randomUUID(), one.visits[0], "keep")));

    // Signature, notes, payment link.
    check("a checklist needs a signature or a reason", await fails(tx, (sp) => sp`
      insert into visit_signatures (company_id, job_id, visit_id) values (${company.id}, ${one.id}, ${one.visits[0]})`));
    await tx`insert into visit_signatures (company_id, job_id, visit_id, skip_reason) values (${company.id}, ${one.id}, ${one.visits[0]}, 'Client left')`;
    check("one checklist per visit", await fails(tx, (sp) => sp`
      insert into visit_signatures (company_id, job_id, visit_id, skip_reason) values (${company.id}, ${one.id}, ${one.visits[0]}, 'Again')`));
    await tx`insert into visit_notes (company_id, job_id, visit_id, content) values (${company.id}, ${one.id}, ${one.visits[0]}, 'Scratched')`;
    await tx`delete from job_visits where id = ${one.visits[0]}`;
    check("deleting a visit keeps its note and checklist on the job", (await tx`
      select 1 from visit_notes n join visit_signatures s on s.job_id = n.job_id
      where n.job_id = ${one.id} and n.visit_id is null and s.visit_id is null`).length === 1);
    await tx`insert into payments (company_id, client_id, kind, method, amount, paid_on) values (${company.id}, ${client.id}, 'payment', 'payment_link', 100, current_date)`;
    check("payment link is a payment method", true);

    // Logins: the role decides the desktop, and a new password voids the old link's state.
    const [person] = await tx`insert into team_members (company_id, name) values (${company.id}, 'Invite Test') returning id`;
    const desktop = async () => (await tx`select raw_app_meta_data -> 'desktop' as d from auth.users where raw_app_meta_data ->> 'member_id' = ${person.id}`)[0].d;
    await createLogin(tx, { id: person.id, companyId: company.id }, "invite.test@example.co.uk", "a long password");
    const login = await findLogin(tx, person.id);
    check("an invited user has a login that stays in the app", login.email === "invite.test@example.co.uk" && (await desktop()) === false);
    await tx`update team_members set role = 'admin' where id = ${person.id}`;
    await syncLogin(tx, person.id);
    check("an administrator opens the desktop", (await desktop()) === true);
    await tx`update team_members set active = false where id = ${person.id}`;
    await syncLogin(tx, person.id);
    check("a deactivated administrator does not", (await desktop()) === false);
    await setLoginPassword(tx, login.id, "another password");
    check("a new password changes what the link was signed with", (await findLogin(tx, person.id)).hash !== login.hash);

    throw new Error("__rollback__");
  });
} catch (e) {
  if (e.message !== "__rollback__") {
    console.error(e);
    process.exit(1);
  }
}

await sql.end();
console.log(`field app: ${passed} checks passed (rolled back)`);
