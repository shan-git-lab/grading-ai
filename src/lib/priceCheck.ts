import type { ComicAppraisal } from "./schema";
import known from "@/data/known-original-prices.json";

/**
 * Deterministic price-vs-era check. A cover price far above what that era charged means
 * the copy is a later reprint / facsimile, whatever the AI said about the edition.
 *
 * Reference ranges (collector guidance supplied by the app owner):
 *  - Indian comics: Rs 1–5 in the 1960s–80s (Raj Comics ≈ Rs 4–5, ~Rs 6 by the 90s),
 *    Rs 6–25 in the 1990s, ₹50+ is the modern reprint range.
 *  - US comics: 12¢–$1.50 for vintage originals; $3.99–$5.99 on vintage-looking covers = facsimile.
 *  - UK pence prices (10p, 25p …) are distribution variants, not reprints — never flagged.
 */

/** Bump when rules change; comics checked under an older version get the new rule re-applied. */
export const PRICE_CHECK_VERSION = 3;

/**
 * Value floor for ORIGINAL 1980s Indian comics with a low cover price (collector guidance from the app owner):
 * first prints sell for at least ₹1,000, and rarity (key issue, first appearance) pushes the price up from there.
 * Applied once per rules version, and only ever raises values. Edit the numbers here.
 */
export const VINTAGE_80S_MAX_COVER_RS = 5; // "under Rs 5" band; Rs 5 itself is included (Raj Comics started 1980s books at Rs 4–5)
export const VINTAGE_80S_FLOOR_INR = { low: 1000, mid: 1500, high: 2500 };

function vintage80sFloor(a: ComicAppraisal): boolean {
  if (a.market_region !== "India" || a.is_likely_reprint || a.edition_type === "Facsimile / Modern Reprint") return false;
  const year = claimedYear(a);
  const price = parsePrice(a);
  return year !== null && year >= 1980 && year <= 1989 && price !== null && price > 0 && price <= VINTAGE_80S_MAX_COVER_RS;
}

/** Raise the valuation to the 1980s floor (scaled up for key issues / first appearances). Returns true if it changed anything. */
export function applyVintage80sFloor(a: ComicAppraisal): boolean {
  if (!vintage80sFloor(a)) return false;
  const rarity =
    a.key_issue_status === "Key Issue" || (a.first_appearances ?? []).length > 0 ? 2 : a.key_issue_status === "Possible Key" ? 1.5 : 1;
  const f = VINTAGE_80S_FLOOR_INR;
  const r10 = (n: number) => Math.round(n / 10) * 10;
  const cur = a.estimated_raw_fmv_inr;
  const next = {
    low: Math.max(cur.low, r10(f.low * rarity)),
    mid: Math.max(cur.mid, r10(f.mid * rarity)),
    high: Math.max(cur.high, r10(f.high * rarity)),
  };
  next.mid = Math.max(next.mid, next.low);
  next.high = Math.max(next.high, next.mid);
  if (next.low === cur.low && next.mid === cur.mid && next.high === cur.high) return false;
  a.estimated_raw_fmv_inr = next;
  a.estimated_raw_fmv_usd = undefined; // derived from INR × FX in the UI
  return true;
}

/** Rupees per dollar used when valuing a flipped US reprint (the app\'s FX box is display-only). */
const REPRINT_VALUE_FX = 85;

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/**
 * Original cover prices known for specific titles — edit src/data/known-original-prices.json.
 * A copy priced ABOVE the original is a later reprint.
 */
export const KNOWN_ORIGINAL_PRICES: { title: string; aliases: string[]; rupees: number }[] =
  (known.titles as { title: string; aliases?: string[]; original_price_rs: number }[]).map((k) => ({
    title: k.title,
    aliases: [k.title, ...(k.aliases ?? [])].map(norm).filter(Boolean),
    rupees: k.original_price_rs,
  }));

function findKnown(a: ComicAppraisal) {
  const hay = norm(`${a.title_english} ${a.title_original_script} ${a.story_title}`);
  return KNOWN_ORIGINAL_PRICES.find((k) => k.aliases.some((al) => hay.includes(al)));
}

function knownViolation(a: ComicAppraisal): string | null {
  const price = parsePrice(a);
  if (price === null || a.market_region !== "India") return null;
  const k = findKnown(a);
  if (k && price > k.rupees)
    return `Printed price ${a.printed_cover_price.trim()} is above the known original price of Rs ${k.rupees} for "${k.title}" — a later reprint.`;
  return null;
}

/** Price as a number in rupees (India) or dollars (International); null if unreadable / not comparable. */
export function parsePrice(a: Pick<ComicAppraisal, "printed_cover_price" | "market_region">): number | null {
  const raw = a.printed_cover_price.trim();
  if (!raw || /not visible/i.test(raw)) return null;
  const num = raw.match(/(\d+(?:\.\d+)?)/);
  if (!num) return null;
  const n = parseFloat(num[1]);
  if (a.market_region === "India") {
    if (/[$¢£]|\d\s*p\b/i.test(raw)) return null;
    return n;
  }
  if (/\d\s*p\b|£/i.test(raw)) return null; // UK pence
  if (/¢/.test(raw)) return n / 100;
  if (/\$/.test(raw)) return n;
  return null;
}

/** Year the cover claims to be from (publication year, else era text). */
export function claimedYear(a: Pick<ComicAppraisal, "publication_year" | "estimated_era">): number | null {
  for (const text of [a.publication_year, a.estimated_era]) {
    const y = text.match(/\b(19|20)\d{2}\b/);
    if (y) return parseInt(y[0], 10);
    const d = text.match(/\b((?:19|20)\d)0s\b/);
    if (d) return parseInt(d[1] + "0", 10);
  }
  const era = a.estimated_era.toLowerCase();
  if (era.includes("golden")) return 1950;
  if (era.includes("silver")) return 1960;
  if (era.includes("bronze")) return 1975;
  if (era.includes("copper")) return 1987;
  return null;
}

function violation(a: ComicAppraisal): string | null {
  const price = parsePrice(a);
  if (price === null) return null;
  const known = knownViolation(a);
  if (known) return known;
  if (a.market_region === "India" && findKnown(a))
    return null; // title has a known original price that this copy matches; skip general era ranges
  const year = claimedYear(a);
  const shown = a.printed_cover_price.trim();

  if (a.market_region === "India") {
    if (price >= 50) return `Printed price ${shown} is in the modern reprint range (₹50+); originals cost far less.`;
    if (year !== null && year <= 1989 && price > 6)
      return `Printed price ${shown} is far above the Rs 1–6 charged for Indian comics of the ${Math.floor(year / 10) * 10}s (e.g. Raj Comics ≈ Rs 4–5) — likely a later reprint.`;
    if (year !== null && year >= 1990 && year <= 1999 && price > 25)
      return `Printed price ${shown} is above the Rs 6–25 range of 1990s Indian comics — likely a later reprint.`;
    return null;
  }
  if (year !== null && year <= 1989 && price > 2)
    return `Printed price ${shown} is far above the 12¢–$1.50 of ${Math.floor(year / 10) * 10}s US comics — likely a facsimile / reprint.`;
  if (year !== null && year >= 1990 && year <= 1999 && price >= 3.5)
    return `Printed price ${shown} is above 1990s cover prices (about $1–$3) — likely a facsimile / reprint.`;
  return null;
}

/**
 * Apply the check once per rules version, so a later manual correction by the user is not
 * overridden. `a.price_check_version` holds the version already applied (0 = never).
 * Version 1 comics only get the known-original-price rule re-applied. Mutates `a`;
 * returns a human-readable note if it changed anything.
 */
export function applyPriceEraCheck(a: ComicAppraisal): string | null {
  const prev = a.price_check_version;
  if (prev >= PRICE_CHECK_VERSION) return null;
  a.price_check_version = PRICE_CHECK_VERSION;
  if (a.is_likely_reprint || a.edition_type === "Facsimile / Modern Reprint") return null;
  const why = prev === 0 ? violation(a) : knownViolation(a);
  if (!why) {
    applyVintage80sFloor(a); // silent: only raises the value of an original 1980s book
    return null;
  }
  a.is_likely_reprint = true;
  a.edition_type = "Facsimile / Modern Reprint";
  a.reprint_clues = [...a.reprint_clues, why];
  if (a.key_issue_status !== "Not Key") {
    a.key_issue_status = "Not Key";
    a.key_issue_notes = `Reprint / facsimile — not itself a key issue. ${a.key_issue_notes}`.trim();
  }
  // A reprint is worth roughly its cover price up to a few times that — not the original's value.
  const price = parsePrice(a);
  let valueNote = "";
  if (price !== null) {
    const rs = a.market_region === "India" ? price : price * REPRINT_VALUE_FX;
    const r10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);
    a.estimated_raw_fmv_inr = { low: r10(rs), mid: r10(rs * 2), high: r10(rs * 3) };
    a.estimated_raw_fmv_usd = undefined; // derived from INR × FX in the UI
    valueNote = ` Value reset to ₹${a.estimated_raw_fmv_inr.low}–₹${a.estimated_raw_fmv_inr.high}.`;
  }
  return `${a.title_english} ${a.issue_number}: ${why}${valueNote}`;
}
