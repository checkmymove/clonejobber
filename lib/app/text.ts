/**
 * Free text shown in the app. A collaborator never sees prices, and prices are also
 * written inside product descriptions and instructions, so the server filters them out.
 */
const AMOUNT = /(?:£|\bGBP\b)\s?\d(?:[\d,.]*\d)?(?:\s*\+\s*VAT\b)?|\b\d(?:[\d,.]*\d)?\s?(?:pounds|GBP)\b/gi;
const HAS_AMOUNT = new RegExp(AMOUNT.source, "i");
const PRICE_WORDS = /\b(?:per\s+hour|hourly|rates?|charges?|charged|prices?|priced|pricing|deposit|paid|payments?|costs?|fees?|total|balance|additional\s+time|per\s+\d+\s*min(?:ute)?s?)\b/i;
const HOURLY_FIGURE = /\b\d+(?:[.,]\d+)?\s*(?:per\s+|\/\s*)(?:hour|hr)\b/i;
const EDGE_SEPARATORS = /^[\s\-–—:|,=]+|[\s\-–—:|,=]+$/g;

function withoutAmount(line: string): string {
  if (!HAS_AMOUNT.test(line) && !line.includes("£")) return line;
  return line
    .replace(AMOUNT, "")
    .replace(/£/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(EDGE_SEPARATORS, "");
}

/** Removes money figures and keeps every line: for addresses, parking and inventory. */
export function stripAmounts(text: string): string {
  return text.split(/\r?\n/).map(withoutAmount).join("\n").trim();
}

/**
 * For descriptions, instructions and names: lines about pricing disappear whole, and
 * a figure in any other line is cut out, so "10 - Medium Boxes - £2.50" keeps the boxes.
 */
export function hidePrices(text: string): string {
  const kept: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*pricing\b/i.test(line)) continue;
    if (HOURLY_FIGURE.test(line)) continue;
    const priced = HAS_AMOUNT.test(line) || line.includes("£");
    if (!priced) {
      kept.push(line);
      continue;
    }
    // Judged without the figure, so "(£1,250 + VAT)" does not condemn the whole line.
    const rest = withoutAmount(line);
    if (/[a-z]/i.test(rest) && !PRICE_WORDS.test(rest)) kept.push(rest);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const comparable = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Job instructions often hold "Delivery Address: …". A line repeating a delivery already
 * on screen is dropped; when the job has no delivery address, the line supplies it.
 */
export function splitInstructions(instructions: string, deliveries: string[]): { delivery: string; rest: string } {
  const known = deliveries.map(comparable).filter(Boolean);
  let delivery = "";
  const rest: string[] = [];
  for (const line of instructions.split(/\r?\n/)) {
    const match = /^\s*delivery address\s*:(.*)$/i.exec(line);
    if (!match) {
      rest.push(line);
      continue;
    }
    const value = match[1].trim();
    const found = comparable(value);
    if (!found) continue;
    if (!known.length && !delivery) delivery = value;
    else if (!known.some((k) => k.includes(found) || found.includes(k))) rest.push(line);
  }
  return { delivery, rest: rest.join("\n").replace(/\n{3,}/g, "\n\n").trim() };
}

/**
 * Job instructions, except when that field holds the contract: the desktop's Terms and
 * conditions box saves there too, and the client's terms are not for the crew.
 */
export function crewInstructions(text: string): string {
  return /company information|terms\s*(?:and|&)\s*conditions|limitation of liability/i.test(text) ? "" : text;
}
