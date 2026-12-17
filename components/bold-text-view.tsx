import { Fragment } from "react";
import { boldSegments } from "@/lib/bold-text";

/** Text with its "**bold**" runs shown in bold; line breaks are left to the container. */
export function BoldText({ text, strongClassName = "font-bold text-ink" }: { text: string; strongClassName?: string }) {
  return (
    <>
      {boldSegments(text).map((s, i) =>
        s.bold ? (
          <strong key={i} className={strongClassName}>
            {s.text}
          </strong>
        ) : (
          <Fragment key={i}>{s.text}</Fragment>
        ),
      )}
    </>
  );
}
