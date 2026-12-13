import { z } from "zod";
import { KNOWN_ORIGINAL_PRICES, applyPriceEraCheck } from "./priceCheck";

export const CONDITIONS = ["Poor", "Fair", "Good", "Fine", "Near Mint"] as const;
export type ComicCondition = (typeof CONDITIONS)[number];

export const MARKET_REGIONS = ["India", "International"] as const;
export type MarketRegion = (typeof MARKET_REGIONS)[number];

export const COMIC_LANGUAGES = ["English", "Hindi", "Bilingual (English/Hindi)"] as const;
export type ComicLanguage = (typeof COMIC_LANGUAGES)[number];

export const PUBLISHERS = [
  "Marvel",
  "DC",
  "Image",
  "Dark Horse",
  "IDW",
  "Archie",
  "Indrajal Comics",
  "Amar Chitra Katha",
  "Raj Comics",
  "Diamond Comics",
  "Manoj Comics",
  "Tulsi Comics",
  "Tinkle",
  "Other",
] as const;

export const FORMATS = [
  "Single Issue",
  "Graphic Novel / TPB",
  "Digest / Annual",
  "Slabbed / Graded",
] as const;

export const EDITION_TYPES = [
  "Original Print",
  "Direct Edition",
  "Newsstand Edition",
  "Variant Cover",
  "Facsimile / Modern Reprint",
  "Unknown",
] as const;

const fmvRange = <T extends z.ZodTypeAny>(n: T) =>
  z.object({ low: n, mid: n, high: n });

/** CGC standard grading scale (source: cgccomics.com/grading/grading-scale, standard scale). */
export const GRADE_SCALE = [
  { grade: "10.0", abbr: "GM", name: "Gem Mint", desc: "Top grade; no manufacturing or handling defects" },
  { grade: "9.9", abbr: "M", name: "Mint", desc: "Almost identical to 10.0; one very minor manufacturing flaw, no handling flaws" },
  { grade: "9.8", abbr: "NM/M", name: "Near Mint/Mint", desc: "Nearly perfect; negligible defects of either kind" },
  { grade: "9.6", abbr: "NM+", name: "Near Mint+", desc: "Very well preserved; several minor defects" },
  { grade: "9.4", abbr: "NM", name: "Near Mint", desc: "Very well preserved; minor wear, small defects" },
  { grade: "9.2", abbr: "NM-", name: "Near Mint-", desc: "Very well preserved; some wear, small defects" },
  { grade: "9.0", abbr: "VF/NM", name: "Very Fine/Near Mint", desc: "Very well preserved with good eye appeal; a number of minor defects" },
  { grade: "8.5", abbr: "VF+", name: "Very Fine+", desc: "Attractive; one moderate defect or several small ones" },
  { grade: "8.0", abbr: "VF", name: "Very Fine", desc: "Attractive; a moderate defect or accumulated small ones" },
  { grade: "7.5", abbr: "VF-", name: "Very Fine-", desc: "Above average; a moderate defect or accumulated small ones" },
  { grade: "7.0", abbr: "FN/VF", name: "Fine/Very Fine", desc: "Above average; a major defect or accumulated small ones" },
  { grade: "6.5", abbr: "FN+", name: "Fine+", desc: "Above average; a major defect plus smaller ones, or many small defects" },
  { grade: "6.0", abbr: "FN", name: "Fine", desc: "Slightly above average; same defect profile as 6.5" },
  { grade: "5.5", abbr: "FN-", name: "Fine-", desc: "Slightly above average; several moderate defects" },
  { grade: "5.0", abbr: "VG/FN", name: "Very Good/Fine", desc: "Average; several moderate defects" },
  { grade: "4.5", abbr: "VG+", name: "Very Good+", desc: "Slightly below average; multiple moderate defects" },
  { grade: "4.0", abbr: "VG", name: "Very Good", desc: "Below average; multiple moderate defects" },
  { grade: "3.5", abbr: "VG-", name: "Very Good-", desc: "Below average; several major defects or many moderate ones" },
  { grade: "3.0", abbr: "G/VG", name: "Good/Very Good", desc: "Significant handling evidence; several moderate-to-major defects" },
  { grade: "2.5", abbr: "G+", name: "Good+", desc: "Extensive handling evidence; multiple moderate-to-major defects" },
  { grade: "2.0", abbr: "G", name: "Good", desc: "Extensive handling evidence; numerous moderate-to-major defects" },
  { grade: "1.8", abbr: "G-", name: "Good-", desc: "Extensive handling evidence; numerous major defects" },
  { grade: "1.5", abbr: "FA/G", name: "Fair/Good", desc: "Extensive handling evidence; heavy accumulation of major defects" },
  { grade: "1.0", abbr: "FA", name: "Fair", desc: "Very poorly handled; heavy accumulation of major defects" },
  { grade: "0.5", abbr: "PR", name: "Poor", desc: "Heavily defaced; several major defects, and some pieces missing" },
] as const;

/** Page quality values; `cap` is the highest grade CGC allows with that paper. */
export const PAGE_QUALITIES = [
  { value: "White", note: "as at printing; required for 10.0; most post-1990 books" },
  { value: "Off-White to White", note: "very slight edge aging; lowest allowed for 9.9" },
  { value: "Off-White", note: "light aging through the middle, or white pages with light edge aging; 9.8+ needs at least this" },
  { value: "Cream to Off-White", note: "off-white/white centre, aged edges; common 1930s–50s" },
  { value: "Cream", note: "uniform cream colour; rarely given" },
  { value: "Light Tan to Off-White", note: "darker tanned edges", cap: 8.5 },
  { value: "Light Tan to Cream", note: "cream centre, darker edges" },
  { value: "Light Tan", note: "uniform, slightly darker than cream" },
  { value: "Tan to Off-White", note: "darker edges than light tan", cap: 7.5 },
  { value: "Tan to Cream", note: "darker edges, cream centre" },
  { value: "Tan", note: "dark uniform tint" },
  { value: "Dark Tan to Off-White", note: "very dark edges, off-white middle" },
  { value: "Dark Tan", note: "very dark, uniform, not brittle" },
  { value: "Brown to Off-White", note: "extremely dark, off-white middle, not brittle" },
  { value: "Brown to Tan", note: "extremely dark, slightly lighter middle" },
  { value: "Brown", note: "uniformly extremely dark, not brittle" },
  { value: "Slightly Brittle", note: "slight spine splitting or minor corner chipping", cap: 6.5 },
  { value: "Brittle", note: "heavy spine splits and/or chipping", cap: 3.5 },
] as const;

/** e.g. "4.5" -> "VG+ (Very Good+)"; "" if the grade is not on the CGC scale. */
export function gradeLabel(grade: string): string {
  const g = GRADE_SCALE.find((x) => parseFloat(x.grade) === parseFloat(grade));
  return g ? `${g.abbr} (${g.name})` : "";
}

/** App grading parameters, estimated from the photo using the CGC standard scale. */
export const GradingSchema = z.object({
  estimated_grade: z.string().default(""), // CGC scale value, e.g. "4.5"
  page_quality: z.string().default(""), // one of PAGE_QUALITIES
  defects: z.array(z.string()).default([]),
  restoration_suspected: z.boolean().default(false),
  restoration_notes: z.string().default(""),
});
export type Grading = z.infer<typeof GradingSchema>;
export const EMPTY_GRADING: Grading = {
  estimated_grade: "",
  page_quality: "",
  defects: [],
  restoration_suspected: false,
  restoration_notes: "",
};

export const KEY_STATUSES = ["Not Key", "Possible Key", "Key Issue"] as const;
export type KeyStatus = (typeof KEY_STATUSES)[number];

/** Why an issue is a key (the six pillars: debuts, origins, launches, milestones, creators, print anomalies). */
export const KEY_REASONS = [
  "First Full Appearance",
  "First Cameo Appearance",
  "First Cover Appearance",
  "Origin Story",
  "Series Launch / #1",
  "Landmark Early Issue",
  "Death / Resurrection",
  "Costume / Identity Change",
  "Crossover / Team-Up",
  "Anniversary / Milestone Issue",
  "Iconic Creator Run",
  "Iconic Cover Art",
  "Low-Print Newsstand",
  "UK Pence Variant",
  "Print / Color Anomaly",
  "Incentive Variant",
] as const;

export const ComicAppraisalSchema = z.object({
  title_english: z.string(),
  title_original_script: z.string(),
  // Main character / series (e.g. "Nagraj", "Spider-Man"). Optional in old saved data.
  character_or_series: z.string().default(""),
  issue_number: z.string(),
  publication_year: z.string().default(""),
  story_title: z.string().default(""),
  creators: z.array(z.string()).default([]), // "Name — role"
  first_appearances: z.array(z.string()).default([]),
  grading: GradingSchema.default(EMPTY_GRADING),
  market_region: z.enum(MARKET_REGIONS),
  publisher: z.enum(PUBLISHERS),
  language: z.enum(COMIC_LANGUAGES),
  format: z.enum(FORMATS),
  edition_type: z.enum(EDITION_TYPES),
  upc_or_isbn: z.string(),
  printed_cover_price: z.string(),
  estimated_era: z.string(),
  is_likely_reprint: z.boolean(),
  reprint_clues: z.array(z.string()),
  key_issue_notes: z.string(),
  key_issue_status: z.enum(KEY_STATUSES).catch("Not Key"),
  key_issue_reasons: z.array(z.string()).default([]),
  key_checked: z.boolean().default(false), // true once a key-issue review has run
  // Filled by the Google-Search lookup: notable events / panels / facts about this issue, and where they came from.
  issue_highlights: z.array(z.string()).default([]),
  lookup_sources: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
  lookup_done: z.boolean().default(false),
  price_check_version: z.number().default(0), // rules version of the price-vs-era reprint check already applied
  estimated_raw_fmv_inr: fmvRange(z.number().nonnegative()),
  estimated_raw_fmv_usd: fmvRange(z.number().nonnegative()).optional(),
  confidence_score: z.number().min(0).max(1),
});

export type ComicAppraisal = z.infer<typeof ComicAppraisalSchema>;

export type CatalogComic = {
  id: string;
  imageDataUrl?: string;
  condition: ComicCondition;
  addedAt: string; // ISO string
  notes?: string;
  /** Reserved for a later iteration: interior page photos (compressed data URLs). */
  interiorImages?: string[];
  appraisal: ComicAppraisal;
};

/** Group label for comics saved before character_or_series existed. */
export function characterOf(a: { character_or_series?: string }): string {
  const c = (a.character_or_series ?? "").trim();
  return c && c.toLowerCase() !== "unknown" ? c : "Uncategorised";
}

export type DisplayCurrency = "INR" | "USD";

/**
 * Deterministic key-issue rules, applied after the model answers:
 *  - a reprint / facsimile of a key cover is a reading copy, never itself a key;
 *  - a stated first appearance on an original print is at least a "Possible Key".
 */
export function applyKeyIssueGuards(a: ComicAppraisal): void {
  a.key_checked = true;
  const reprint = a.is_likely_reprint || a.edition_type === "Facsimile / Modern Reprint";
  if (reprint && a.key_issue_status !== "Not Key") {
    a.key_issue_status = "Not Key";
    a.key_issue_notes = `Reprint / facsimile — not itself a key issue. ${a.key_issue_notes}`.trim();
  } else if (!reprint && a.key_issue_status === "Not Key" && a.first_appearances.length > 0) {
    a.key_issue_status = "Possible Key";
  }
}

/** One comic found in a photo, with its cover location (normalised 0–1000: [ymin, xmin, ymax, xmax]). */
export type DetectedComic = {
  appraisal: ComicAppraisal;
  box?: [number, number, number, number];
};

function extractJson(raw: string): { ok: true; json: unknown } | { ok: false; errors: string[] } {
  let text = raw.trim();
  const fence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  else text = text.replace(/^```(?:json|JSON)?/, "").replace(/```$/, "").trim();
  if (!text.startsWith("{") && !text.startsWith("[")) {
    const starts = [text.indexOf("{"), text.indexOf("[")].filter((i) => i !== -1);
    const start = starts.length ? Math.min(...starts) : -1;
    const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (start !== -1 && end > start) text = text.slice(start, end + 1);
  }
  if (!text) return { ok: false, errors: ["Nothing pasted yet."] };
  try {
    return { ok: true, json: JSON.parse(text) };
  } catch (e) {
    return {
      ok: false,
      errors: [`Not valid JSON: ${e instanceof Error ? e.message : "parse error"}`],
    };
  }
}

function cleanBox(v: unknown): DetectedComic["box"] {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && isFinite(n)))
    return undefined;
  const [y0, x0, y1, x1] = v.map((n) => Math.min(1000, Math.max(0, n)));
  return y1 - y0 > 20 && x1 - x0 > 20 ? [y0, x0, y1, x1] : undefined;
}

/**
 * Parse a model reply that lists one or MANY comics. Accepts {"comics":[…]},
 * a bare array, or a single object. Comics that fail validation are skipped and
 * reported in `skipped`; fails only if none are valid.
 */
export function parseComicsJson(
  raw: string,
):
  | { ok: true; comics: DetectedComic[]; skipped: string[] }
  | { ok: false; errors: string[] } {
  const ex = extractJson(raw);
  if (!ex.ok) return ex;
  const j = ex.json as { comics?: unknown } | unknown[] | null;
  const items: unknown[] = Array.isArray(j)
    ? j
    : j && typeof j === "object" && Array.isArray((j as { comics?: unknown }).comics)
      ? ((j as { comics: unknown[] }).comics)
      : [j];
  const comics: DetectedComic[] = [];
  const skipped: string[] = [];
  items.forEach((item, i) => {
    const { bounding_box, ...rest } = (item ?? {}) as Record<string, unknown>;
    const r = ComicAppraisalSchema.safeParse(rest);
    if (!r.success) {
      const prefix = items.length > 1 ? `comic ${i + 1}: ` : "";
      skipped.push(
        ...r.error.issues.map((is) => `${prefix}${is.path.length ? is.path.join(".") : "(root)"}: ${is.message}`),
      );
      return;
    }
    // The model sometimes lists the holder/label as a "defect"; drop those.
    r.data.grading.defects = r.data.grading.defects.filter(
      (d) => !/\b(slab|slabbed|holder|label|case|cgc|cbcs|pgx)\b/i.test(d),
    );
    applyPriceEraCheck(r.data);
    applyKeyIssueGuards(r.data);
    comics.push({ appraisal: r.data, box: cleanBox(bounding_box) });
  });
  if (comics.length === 0) return { ok: false, errors: skipped.length ? skipped : ["No comics found."] };
  return { ok: true, comics, skipped };
}

/** Single-comic variant used by the one-at-a-time flows. */
export function parseAppraisalJson(
  raw: string,
):
  | { ok: true; data: ComicAppraisal }
  | { ok: false; errors: string[] } {
  const r = parseComicsJson(raw);
  if (!r.ok) return r;
  if (r.comics.length > 1)
    return {
      ok: false,
      errors: [`This reply lists ${r.comics.length} comics. Use “📷 Add Multiple” to catalogue them all at once.`],
    };
  return { ok: true, data: r.comics[0].appraisal };
}

export type Box = [number, number, number, number];

/** Parse the reply of the detect pass into valid cover boxes (reading order preserved). */
export function parseBoxesJson(
  raw: string,
): { ok: true; boxes: Box[] } | { ok: false; errors: string[] } {
  const ex = extractJson(raw);
  if (!ex.ok) return ex;
  const j = ex.json as { comics?: unknown } | unknown[] | null;
  const items: unknown[] = Array.isArray(j)
    ? j
    : j && typeof j === "object" && Array.isArray((j as { comics?: unknown }).comics)
      ? (j as { comics: unknown[] }).comics
      : [];
  const boxes = items
    .map((it) => cleanBox((it as { bounding_box?: unknown } | null)?.bounding_box ?? it))
    .filter((b): b is Box => !!b);
  return { ok: true, boxes };
}

export const DETECT_COMICS_PROMPT = `Look at this photo and find every distinct comic book whose FRONT COVER is visible, including bagged / boarded books and books that partly overlap. For each one, give a tight bounding box around its front cover as four integers [ymin, xmin, ymax, xmax], each from 0 to 1000, relative to the whole photo ((0,0) is the top-left corner). List them in reading order: left to right, then top to bottom. Do not count the same book twice, do not count backgrounds, shelves or loose items, and do not invent books. If the photo shows a single comic, return one entry. If it shows none, return an empty list.

Return ONLY raw, valid JSON with no markdown fences and no commentary, in exactly this form:
{"comics": [ {"bounding_box": [ymin, xmin, ymax, xmax]} ]}`;

const KEY_ISSUE_RULES = `KEY ISSUES (fill "key_issue_status", "key_issue_reasons", and explain in "key_issue_notes")
- Decide whether this is a KEY ISSUE: an issue with lasting historical, creative or collector significance beyond a standard run issue. Judge against these six pillars:
  1. Character debuts: first FULL appearance of a major hero / villain / iconic supporting character (e.g. Incredible Hulk #181 for Wolverine, Amazing Spider-Man #300 for Venom, Raj Comics Gen. #14 for Nagraj, Pratishodh Ki Jwala for Super Commando Dhruva, Curfew for Doga); first CAMEO (e.g. Incredible Hulk #180 for Wolverine — always distinguish cameo from full appearance; full appearances rank higher); first COVER appearance.
  2. Origin stories: the first canonical telling of how a major character got their powers or identity.
  3. Series launches and early runs: #1 issues of major series, limited series and solo spin-offs (e.g. Tinkle #1); landmark early issues such as Indrajal Comics #1–#50 (starting with The Phantom in 1964) or Amar Chitra Katha #11 (Krishna, the first Indian title after ten Western fairy-tale issues).
  4. Story milestones: canonical deaths or resurrections; first appearance of an iconic costume, weapon or alias (e.g. Spider-Man's black symbiote suit); historic crossovers and first team-ups (e.g. Nagraj and Super Commando Dhruva, Kohram in Raj Comics); anniversary / milestone numbers (#50, #100, #200, #300).
  5. Iconic creators and cover art: the first issue of a legendary creator's defining run (e.g. Frank Miller on Daredevil, Todd McFarlane on Spider-Man, B. Govind cover art on classic Indrajal Comics); widely homaged, controversial or award-winning covers.
  6. Print, variant and distribution anomalies: low-print late-era newsstand copies (1990s–2010s); UK pence price variants of 1970s–80s Marvel/DC (10p, 12p, 25p, 30p instead of US cents); early color/print quirks or recalled/error covers (e.g. early Indrajal issues showing The Phantom in a blue or purple costume); high-ratio retailer variants (1:25, 1:50, 1:100).
- Look for signals in this order: (a) printed banners, corner boxes and blurbs — "1st Issue", "First Appearance", "Origin Issue", "Introducing…", "Collector's Item", "Death of…", Hindi "विशेषांक" (special issue) and "प्रथम अंक" (first issue), plus changed top-left corner portraits or logos; (b) the issue number and series context — #1, single-digit early issues, round milestone numbers, known breakout issues; (c) creator signatures or cover credits naming a landmark creator; (d) era and originality — printed price must match the original era (12¢–$1.50 or 6p–40p for vintage US/UK; Rs 1.00–5.00 for 1960s–80s Indian comics; Rs 6–25 for 1990s Indian comics) and the imprint must be original (India Book House / IBH for vintage Amar Chitra Katha; Times of India / Bennett, Coleman & Co. for Indrajal).
- FALSE-KEY TRAPS — never call it a "Key Issue" when: it is a modern facsimile or reprint of a classic key (prices of $3.99–$5.99, modern barcodes, ACK Media logos, ₹70+ Indian prices, Raj Comics Collector's Editions) — that is a reading copy, not a key; it is a 2nd or later printing ("Second Printing" text, recolored background, a "2" in the 5th digit of the modern UPC add-on); or you are only guessing because a famous character is on the cover — many classic covers show famous heroes in ordinary, non-key issues.
- "key_issue_status": "Key Issue" only when a pillar is clearly supported by what you can see or know with high confidence; "Possible Key" when it plausibly is one but you cannot verify (say what to verify in "key_issue_notes"); otherwise "Not Key".
- "key_issue_reasons": choose from exactly these tags (use [] when "Not Key"): ${KEY_REASONS.map((r) => `"${r}"`).join(", ")}.
- "key_issue_notes": one or two sentences explaining WHY (or why not), naming the character/event, and whether it rests on a printed cover callout or on your own knowledge.`;

/** Prompt for reviewing an ALREADY-catalogued comic (text details + optional cover image). */
export function buildKeyCheckPrompt(a: ComicAppraisal): string {
  const facts = {
    title: a.title_english,
    title_original_script: a.title_original_script,
    character_or_series: a.character_or_series,
    issue_number: a.issue_number,
    publisher: a.publisher,
    region: a.market_region,
    language: a.language,
    publication_year: a.publication_year,
    era: a.estimated_era,
    story_title: a.story_title,
    creators: a.creators,
    first_appearances: a.first_appearances,
    edition_type: a.edition_type,
    printed_cover_price: a.printed_cover_price,
    is_likely_reprint: a.is_likely_reprint,
    reprint_clues: a.reprint_clues,
    notes: a.key_issue_notes,
  };
  return `You are a comic book historian and key-issue specialist covering Indian and International comics in English and Hindi. A comic has already been catalogued (details below; the cover image may also be attached, possibly low resolution). Decide whether it is a key issue.

CATALOGUED DETAILS (JSON):
${JSON.stringify(facts, null, 2)}

${KEY_ISSUE_RULES}

Return ONLY raw, valid JSON, no markdown fences, in exactly this form:
{"key_issue_status": "Not Key" | "Possible Key" | "Key Issue", "key_issue_reasons": ["tags from the list; [] if Not Key"], "key_issue_notes": "one or two sentences on why or why not"}`;
}

/** Prompt for a Google-Search-grounded lookup of the real issue data (best for US comics). */
export function buildLookupPrompt(a: ComicAppraisal): string {
  return `You are a comic book researcher. Use Google Search to find authoritative information (e.g. comics.org / Grand Comics Database, Marvel/DC wikis, Comic Vine, CGC key-issue notes, Heritage / ComicConnect listings) about this exact issue:

Title: ${a.title_english}${a.title_original_script ? ` (${a.title_original_script})` : ""}
Issue number: ${a.issue_number}
Publisher: ${a.publisher}
Year (if known): ${a.publication_year || a.estimated_era || "unknown"}
Edition clues: ${a.edition_type}${a.is_likely_reprint ? " (likely a reprint)" : ""}

Find the real facts for THIS issue — not a similarly named one. If you cannot confirm it exists with this number and publisher, say so in "key_issue_notes" and leave the other fields empty.

Return ONLY raw, valid JSON, no markdown fences, in exactly this form:
{
  "publication_year": "year of the original publication, or \"\"",
  "story_title": "story / issue title, or \"\"",
  "creators": ["Name — role", "..."],
  "first_appearances": ["characters, items or teams that debut here; [] if none"],
  "issue_highlights": ["3-6 short bullets: the major plot events, deaths, reveals, famous panels or scenes in this issue, and why collectors care"],
  "key_issue_status": "Not Key" | "Possible Key" | "Key Issue",
  "key_issue_reasons": ["tags chosen ONLY from: ${KEY_REASONS.join(" | ")}"],
  "key_issue_notes": "one or two sentences on why this is or is not a key issue"
}
Only state what your search results support. Do not guess. A modern reprint of a key issue is a reading copy, not a key.`;
}

const LookupSchema = z.object({
  publication_year: z.string().default(""),
  story_title: z.string().default(""),
  creators: z.array(z.string()).default([]),
  first_appearances: z.array(z.string()).default([]),
  issue_highlights: z.array(z.string()).default([]),
  key_issue_status: z.enum(KEY_STATUSES).catch("Not Key"),
  key_issue_reasons: z.array(z.string()).default([]),
  key_issue_notes: z.string().default(""),
});

const mergeUnique = (a: string[], b: string[]) => {
  const seen = new Set(a.map((x) => x.toLowerCase().trim()));
  return [...a, ...b.filter((x) => x.trim() && !seen.has(x.toLowerCase().trim()))];
};

/** Merge a grounded lookup reply into the appraisal (existing non-empty facts are kept; guards applied). */
export function parseLookupJson(
  raw: string,
  current: ComicAppraisal,
  sources: { title: string; url: string }[],
): { ok: true; data: ComicAppraisal } | { ok: false; errors: string[] } {
  const ex = extractJson(raw);
  if (!ex.ok) return ex;
  const r = LookupSchema.safeParse(Array.isArray(ex.json) ? ex.json[0] : ex.json);
  if (!r.success) return { ok: false, errors: r.error.issues.map((i) => i.message) };
  const d = r.data;
  const merged: ComicAppraisal = {
    ...current,
    publication_year: current.publication_year || d.publication_year,
    story_title: current.story_title || d.story_title,
    creators: mergeUnique(current.creators ?? [], d.creators),
    first_appearances: mergeUnique(current.first_appearances ?? [], d.first_appearances),
    issue_highlights: d.issue_highlights,
    key_issue_status: d.key_issue_status,
    key_issue_reasons: d.key_issue_reasons,
    key_issue_notes: d.key_issue_notes || current.key_issue_notes,
    key_checked: true,
    lookup_sources: sources,
    lookup_done: true,
  };
  applyKeyIssueGuards(merged);
  return { ok: true, data: merged };
}

const KeyCheckSchema = z.object({
  key_issue_status: z.enum(KEY_STATUSES).catch("Not Key"),
  key_issue_reasons: z.array(z.string()).default([]),
  key_issue_notes: z.string().default(""),
});

/** Parse a key-check reply and merge it into the appraisal (guards applied). */
export function parseKeyCheckJson(
  raw: string,
  current: ComicAppraisal,
): { ok: true; data: ComicAppraisal } | { ok: false; errors: string[] } {
  const ex = extractJson(raw);
  if (!ex.ok) return ex;
  const r = KeyCheckSchema.safeParse(Array.isArray(ex.json) ? ex.json[0] : ex.json);
  if (!r.success) return { ok: false, errors: r.error.issues.map((i) => i.message) };
  const merged: ComicAppraisal = {
    ...current,
    key_issue_status: r.data.key_issue_status,
    key_issue_reasons: r.data.key_issue_reasons,
    key_issue_notes: r.data.key_issue_notes || current.key_issue_notes,
  };
  applyKeyIssueGuards(merged);
  return { ok: true, data: merged };
}

export const VISION_CHAT_PROMPT = `You are an expert comic book cataloguer and appraiser covering BOTH Indian and International comics, in English and Hindi (Devanagari script). I am attaching a photograph. It may show ONE comic book cover (possibly with back cover / barcode) or SEVERAL comics laid out together (for example a grid of bagged comics). Identify EVERY comic in the photo and estimate the fair market value of each.

GENERAL RULES
- MULTIPLE COMICS IN ONE PHOTO: return ONE entry per distinct comic, ordered left to right, top to bottom. Never merge two books, never skip a visible book, and never invent books that are not there. Give each entry a "bounding_box" around that comic's front cover: four integers [ymin, xmin, ymax, xmax], each from 0 to 1000, relative to the whole photo (0,0 = top-left). For a photo of a single comic, return one entry with a box around the cover.
- In group photos the covers are small. Only report text, prices, barcodes and credits that you can actually read; otherwise use "Not Visible" / "None" / "". Keep "confidence_score" at 0.6 or lower for any book whose details are small, bagged, glared or partly hidden. If an issue number is hidden but the neighbouring issues of the same series are consecutive, you may infer it — say so in "key_issue_notes" and lower the confidence. Do not estimate a grade from a tiny photo: leave "grading.estimated_grade" as "" unless you can clearly see the condition.
- The issue number is the number printed in the cover\'s issue box (usually near the price). Do NOT mistake anniversary logos or banners (e.g. Marvel\'s "25th Anniversary" seal on 1986 covers), volume numbers, or years for the issue number.
- Read all printed text carefully. If the title is in Devanagari (Hindi), put the Devanagari in "title_original_script" and a transliterated/translated English title in "title_english". For English-only comics, "title_original_script" must be an empty string "".
- "character_or_series" is the main character or series the comic is about, used to file it in a collection (e.g. "Nagraj", "Doga", "Super Commando Dhruva", "Spider-Man", "Batman", "The Phantom", "Mahabharata", "Tinkle"). Use one consistent spelling per character. Use "Unknown" if there is no clear one.
- Decide "market_region": "India" or "International".
- Be honest about uncertainty: lower "confidence_score" (0 to 1) when the image is blurry, cropped, or details are not visible. Never invent barcode digits or prices that you cannot see — use "None" / "Not Visible".

GRADING PARAMETERS (put in the "grading" object) — use the CGC standard grading scale
- "estimated_grade": the physical condition of THIS copy, chosen ONLY from these CGC grades (as a string):
${GRADE_SCALE.map((g) => `  ${g.grade} ${g.abbr} (${g.name}): ${g.desc}`).join("\n")}
- How to judge: look for MANUFACTURING defects (printing, trimming, stapling flaws) and HANDLING defects (spine stress or splits, creases, corner blunting, tears, stains, water damage, writing, stamps, fading, missing pieces). Classify each as minor, moderate or major and match the overall profile to the scale above. A cover photo cannot show interior pages, so be conservative: when in doubt choose the LOWER adjacent grade and lower "confidence_score". If the book is already in a graded holder (CGC / CBCS / PGX), copy the grade printed on the label instead and set "format" to "Slabbed / Graded". If the photo is too blurry or small to judge, use "".
- "page_quality": only if the paper colour is visible (e.g. a label or open pages); otherwise "". Choose from: ${PAGE_QUALITIES.map((q) => q.value).join(", ")}. Grade caps by paper: ${PAGE_QUALITIES.filter((q) => "cap" in q).map((q) => `${q.value} max ${"cap" in q ? q.cap : ""}`).join("; ")}. Vintage Indian newsprint is often Tan or darker.
- "defects": short strings for every visible physical flaw of the comic itself, with severity (e.g. "minor spine stress", "moderate corner crease", "major water stain on top edge", "rusty staples"). Never mention the holder, label or case. [] if none or not visible.
- "restoration_suspected": true only if you see signs of restoration (colour touch, glued tears, re-glossing, replaced staples, fills). Describe in "restoration_notes" (quality A excellent / B fine / C poor and how much, if you can tell); otherwise false and "". Restored books sell for far less.
- Value THIS copy at that grade, not an average copy.

CREDITS, YEAR AND KEY INFO (from the cover, label or credits box)
- "publication_year": the year printed on the label or cover (e.g. "1987"), else "".
- "story_title": the story / issue title as printed, transliterated to English (e.g. "Pratishodh Ki Jwala").
- "creators": each as "Name — role", e.g. "Anupam Sinha — story & art". Only what is actually shown; [] if none.
- "first_appearances": characters or elements the label or cover says debut in this issue, e.g. "Super Commando Dhruv". [] if none is stated. Do not claim a first appearance unless it is stated or you are highly confident; if unsure, say so in "key_issue_notes".
- "character_or_series": the main character the book features (or that debuts in it), even when the printed title is just the publisher's numbered line.
- Hindi price/number words: "मूल्य" means price and "संख्या" means issue number (e.g. "मूल्य 4.00 संख्या 74" = Rs 4.00, issue 74).

${KEY_ISSUE_RULES}

IF INTERNATIONAL (Marvel, DC, Image, Dark Horse, IDW, Archie, etc.)
- Cover price: vintage originals show roughly 12¢ to $1.50 (e.g. 12¢, 25¢, 60¢, 75¢, $1.00, $1.25). UK pence prices (10p, 12p, 25p, 30p) on 1970s–80s Marvel/DC are UK/India distribution variants. Modern facsimiles / reprints show $3.99 to $5.99. A modern price on a vintage-looking cover strongly suggests a facsimile.
- UPC barcode: a modern 12-digit UPC with a 5-digit add-on (issue / cover / printing) is typical of the modern era. Older books have a 2-digit add-on, or Direct Edition box art / Newsstand barcode box instead. For trade paperbacks / graphic novels look for a 978 or 979 ISBN.
- Check publisher logos: updated / modern logos or "Facsimile Edition" / "True Believers" / "Reprint" markings on a vintage-looking cover indicate a reprint.
- Distinguish Direct Edition vs Newsstand Edition by LOOKING at the bottom-left corner of each cover (1980s Marvel/DC): a small box with a character head or logo in that corner means DIRECT EDITION; a printed UPC barcode in that corner means NEWSSTAND EDITION. Check each book separately — a group photo usually mixes both. If the corner is unreadable, use "Unknown" rather than guessing.

IF INDIAN (Indrajal Comics, Amar Chitra Katha, Raj Comics, Diamond Comics, Manoj Comics, Tulsi Comics, Tinkle, etc.)
- Cover price: vintage originals usually show Rs. 1.00 to Rs. 5.00 (1960s–80s) or Rs. 6 to Rs. 25 (1990s); modern reprints show ₹50 to ₹150 or more.
- Publisher imprint: India Book House (IBH) imprints indicate the older original printings of Amar Chitra Katha; ACK Media imprints indicate later / modern reprints.
- Note language (English / Hindi / Bilingual) and any series numbering printed on the cover.
- PRICE-VS-ERA SANITY CHECK (critical). Indian cover prices rose slowly, so the printed price must be consistent with the claimed era. Approximate collector reference points (not exhaustive; treat as guides, not exact):
  * Raj Comics: launched in the mid-1980s at about Rs 4, rose to about Rs 5 in the late 1980s, and about Rs 6 by the 1990s.
  * KNOWN ORIGINAL PRICES for specific titles (owner-supplied; any higher printed price means a later reprint): ${KNOWN_ORIGINAL_PRICES.map((k) => `${k.title} = Rs ${k.rupees}`).join("; ") || "none yet"}.
  * General Indian comics: Rs 1.00–5.00 in the 1960s–80s; Rs 6–25 through the 1990s; ₹50–₹150+ (and ₹70+) is the modern reprint range.
  * Amar Chitra Katha, IBH-era originals (1970s–80s): roughly Rs 1.50 to Rs 5 (often about Rs 5 in the 1980s).
  * Indrajal Comics (1964–1990): single-digit rupee prices throughout.
  * A price above the range for the book\'s claimed era (e.g. Rs 10 or more on a book styled as 1970s–80s, or ₹50+ on any vintage-styled book) is almost certainly a LATER REPRINT, not an original. Rs 6–25 is normal for genuine 1990s books.
- RULE: if the printed price is clearly higher than the era-typical price above, or the imprint is ACK Media / a modern logo / has a modern barcode, then set "is_likely_reprint" to true, set "edition_type" to "Facsimile / Modern Reprint", add the price mismatch to "reprint_clues" (e.g. "Printed price Rs 15 vs about Rs 5 for the original"), and set "estimated_era" from the REPRINT's print date or price level (the 1990s–2020s), NOT from the original story's first publication date. NEVER mark "Original Print" when the price contradicts the era. If you cannot tell, use "Unknown" and lower "confidence_score".
- Reprints are worth far less than originals: value a reprint at roughly its cover price up to a few times that, not at vintage-original prices.
- ERA: Indian comics do NOT use Golden/Silver/Bronze/Copper Age labels. For "estimated_era" give only the printing year if visible (e.g. "1985") or the decade (e.g. "1980s"), nothing else.

VALUATION
- Provide realistic raw (ungraded) fair market value in INR in "estimated_raw_fmv_inr" with "low", "mid", "high" as plain numbers (no currency symbols or commas), and the same in USD in "estimated_raw_fmv_usd". Assume a typical used / mid-grade copy. Do NOT compute any buy offers.
- INDIAN 1980s ORIGINALS (cover price Rs 5 or less, printed 1980–1989): a genuine first print sells for at least ₹1,000 even in modest condition (low ≥ 1000, mid ≥ 1500, high ≥ 2500). Rarity pushes it higher — key issues, first appearances, low-print or hard-to-find titles, high grades and desirable characters can be worth several times that. Never value such an original below ₹1,000.

OUTPUT FORMAT
Return ONLY raw, valid JSON — no markdown fences, no commentary before or after — in the form {"comics": [ ...one object per comic... ]}. Each object in "comics" has exactly this shape and these allowed values:

{
  "bounding_box": [ymin, xmin, ymax, xmax],
  "title_english": "string",
  "title_original_script": "string (Devanagari if Hindi, else empty string)",
  "character_or_series": "string — main character or series, e.g. \\"Nagraj\\", \\"Spider-Man\\", or \\"Unknown\\"",
  "publication_year": "string, e.g. \\"1987\\", or \\"\\" if unknown",
  "story_title": "string, or \\"\\"",
  "creators": ["Name — role, e.g. Anupam Sinha — story & art; [] if none shown"],
  "first_appearances": ["e.g. Super Commando Dhruv; [] if none stated"],
  "grading": {
    "estimated_grade": "a CGC grade from the list above as a string, e.g. \\"4.5\\", or \\"\\" if unknown",
    "page_quality": "one of the page qualities above, or \\"\\"",
    "defects": ["short strings with severity; [] if none or not visible"],
    "restoration_suspected": true | false,
    "restoration_notes": "string, or \\"\\""
  },
  "issue_number": "string, e.g. \\"1\\", \\"#129\\", \\"Not Visible\\"",
  "market_region": "India" | "International",
  "publisher": "Marvel" | "DC" | "Image" | "Dark Horse" | "IDW" | "Archie" | "Indrajal Comics" | "Amar Chitra Katha" | "Raj Comics" | "Diamond Comics" | "Manoj Comics" | "Tulsi Comics" | "Tinkle" | "Other",
  "language": "English" | "Hindi" | "Bilingual (English/Hindi)",
  "format": "Single Issue" | "Graphic Novel / TPB" | "Digest / Annual" | "Slabbed / Graded",
  "edition_type": "Original Print" | "Direct Edition" | "Newsstand Edition" | "Variant Cover" | "Facsimile / Modern Reprint" | "Unknown",
  "upc_or_isbn": "string — exact 12+5 digit UPC or 978/979 ISBN if visible, else \\"None\\"",
  "printed_cover_price": "string, e.g. \\"$0.75\\", \\"$3.99\\", \\"Rs. 1.50\\", \\"₹75\\", or \\"Not Visible\\"",
  "estimated_era": "string. International: e.g. \\"Bronze Age (1970s)\\", \\"Copper Age (1980s)\\", \\"Modern (2020s)\\". Indian: year or decade only, e.g. \\"1985\\" or \\"1980s\\"",
  "is_likely_reprint": true | false,
  "reprint_clues": ["short strings describing each clue, empty array if none"],
  "key_issue_notes": "string — why it is or is not a key issue, notable creators, significance, or \\"None\\"",
  "key_issue_status": "Not Key" | "Possible Key" | "Key Issue",
  "key_issue_reasons": ["tags from the list above; [] if Not Key"],
  "estimated_raw_fmv_inr": { "low": number, "mid": number, "high": number },
  "estimated_raw_fmv_usd": { "low": number, "mid": number, "high": number },
  "confidence_score": number between 0 and 1
}`;
