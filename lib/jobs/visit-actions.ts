"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { getCompanyId } from "@/lib/company";
import { saveJobVisit, type VisitSaveInput, type VisitSaveResult } from "@/lib/jobs/visits";

export async function saveJobVisitAction(jobId: string, input: VisitSaveInput): Promise<VisitSaveResult> {
  await requireAdmin();
  const companyId = await getCompanyId();
  if (!companyId) return { ok: false, message: "Job not found." };
  const result = await saveJobVisit(companyId, jobId, input);
  if (result.ok) {
    revalidatePath(`/servicos/${jobId}`);
    revalidatePath("/servicos");
    revalidatePath("/agenda");
    revalidatePath("/");
  }
  return result;
}
