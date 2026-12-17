/**
 * Bold inside plain text: a line description stays plain text in the database,
 * and words to highlight are wrapped in "**", as in "**4 hours minimum**".
 * Markers never cross a line break: the editor closes and reopens them per line.
 */

export type BoldSegment = { text: string; bold: boolean };

const BOLD_RUN = /\*\*([^\n]+?)\*\*/g;

/** One line (or several) split into plain and bold runs; "**" left unpaired stays as text. */
export function boldSegments(text: string): BoldSegment[] {
  const out: BoldSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(BOLD_RUN)) {
    const start = match.index ?? 0;
    if (start > last) out.push({ text: text.slice(last, start), bold: false });
    out.push({ text: match[1], bold: true });
    last = start + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out;
}

/** The text without its bold markers, for places that cannot show bold. */
export function stripBold(text: string): string {
  return text.replace(BOLD_RUN, "$1");
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escaped HTML with <strong> for bold runs and <br/> for line breaks. */
export function boldToHtml(text: string, strongTag = "strong"): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      boldSegments(line)
        .map((s) => (s.bold ? `<${strongTag}>${escapeHtml(s.text)}</${strongTag}>` : escapeHtml(s.text)))
        .join(""),
    )
    .join("<br/>");
}
