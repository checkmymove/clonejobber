/** The words the customer signs, exactly as in the Moving London checklist. */
export const CHECKLIST_STATEMENT =
  "I hereby confirm that all my belongings have been delivered safely. I further confirm that I have inspected the interior of the van and that no items remain inside.";

/** What an admin chooses when completing a job's last open visit. */
export type CompleteChoice = "invoice_now" | "invoice_later" | "new_visit" | "keep";
