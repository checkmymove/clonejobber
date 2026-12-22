import { NewExpenseForm } from "@/components/app/new-expense-form";
import { Box, PageTitle } from "@/components/app/ui";
import { getAppDay, getMyExpenses } from "@/lib/app/queries";
import { requireMember } from "@/lib/auth/member";
import { categoryLabel } from "@/lib/expenses/constants";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function NewExpensePage() {
  const member = await requireMember();
  const [day, mine] = await Promise.all([getAppDay(member), getMyExpenses(member)]);
  return (
    <>
      <PageTitle title="New expense" back="/app" />
      <NewExpenseForm
        today={day.today}
        visits={day.visits.filter((v) => v.open).map((v) => ({ id: v.id, label: v.clientName || v.title }))}
        manager={member.role === "admin"}
        linked={member.memberId !== null}
      />
      {mine.length ? (
        <div className="mt-5">
          <Box title="My last expenses">
            <ul className="divide-y divide-line">
              {mine.map((e) => (
                <li key={e.id} className="flex justify-between gap-3 py-2 text-sm text-ink">
                  <span className="min-w-0"><span className="font-bold">{categoryLabel(e.category)}</span>{e.description ? ` · ${e.description}` : ""}
                    <span className="block text-xs text-ink-soft">{formatDateNumericLondon(e.spentOn)}{e.reimbursed ? " · reimbursed" : ""}</span>
                  </span>
                  <span className="font-bold">{formatGBP(e.amount)}</span>
                </li>
              ))}
            </ul>
          </Box>
        </div>
      ) : null}
    </>
  );
}
