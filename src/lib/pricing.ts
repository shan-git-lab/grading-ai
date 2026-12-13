import type { ComicAppraisal, ComicCondition, DisplayCurrency } from "./schema";

/** Round to the nearest ₹10. */
function roundTo10(n: number): number {
  return Math.round(n / 10) * 10;
}

export function calculateBuyOffer(
  fmvMidInr: number,
  cashPct: number,
  creditPct: number,
): { cashOfferInr: number; creditOfferInr: number } {
  return {
    cashOfferInr: roundTo10((fmvMidInr * cashPct) / 100),
    creditOfferInr: roundTo10((fmvMidInr * creditPct) / 100),
  };
}

export function convertToUsd(amountInr: number, usdRate: number): number {
  if (!usdRate || usdRate <= 0) return 0;
  return amountInr / usdRate;
}

/** Format an INR amount in the chosen display currency. */
export function formatMoney(
  amountInr: number,
  currency: DisplayCurrency,
  usdRate: number,
): string {
  if (currency === "USD") {
    const usd = convertToUsd(amountInr, usdRate);
    return `$${usd.toLocaleString("en-US", {
      minimumFractionDigits: usd < 100 ? 2 : 0,
      maximumFractionDigits: usd < 100 ? 2 : 0,
    })}`;
  }
  return `₹${Math.round(amountInr).toLocaleString("en-IN")}`;
}

export const OFFER_DISCLAIMER =
  "Preliminary Estimate Only — Subject to Physical Inspection (Not an Official CGC/CBCS Grade).";

export function formatWhatsAppSlip(
  appraisal: ComicAppraisal,
  condition: ComicCondition,
  cashOfferInr: number,
  creditOfferInr: number,
  displayCurrency: DisplayCurrency,
  usdRate: number,
): string {
  const m = (n: number) => formatMoney(n, displayCurrency, usdRate);
  const f = appraisal.estimated_raw_fmv_inr;
  const title = appraisal.title_original_script
    ? `${appraisal.title_english} (${appraisal.title_original_script})`
    : appraisal.title_english;
  return [
    "📚 *Grading AI — Offer Slip*",
    "",
    `*${title}* ${appraisal.issue_number}`.trim(),
    `${appraisal.publisher} • ${appraisal.market_region} • ${appraisal.language}`,
    `Edition: ${appraisal.edition_type}${appraisal.is_likely_reprint ? " (likely reprint)" : ""}`,
    `Condition: ${condition}${appraisal.grading?.estimated_grade ? ` (est. grade ${appraisal.grading.estimated_grade}${appraisal.grading.page_quality ? `, ${appraisal.grading.page_quality} pages` : ""})` : ""}`,
    ...(appraisal.key_issue_status && appraisal.key_issue_status !== "Not Key"
      ? [`🔑 ${appraisal.key_issue_status}${appraisal.key_issue_reasons?.length ? `: ${appraisal.key_issue_reasons.join(", ")}` : ""}`]
      : []),
    ...(appraisal.first_appearances?.length ? [`🔑 1st appearance: ${appraisal.first_appearances.join(", ")}`] : []),
    `Cover price: ${appraisal.printed_cover_price} • Era: ${appraisal.estimated_era}`,
    "",
    `Est. raw value: ${m(f.low)} – ${m(f.high)} (mid ${m(f.mid)})`,
    `💵 Cash offer: *${m(cashOfferInr)}*`,
    `🎟️ Store credit: *${m(creditOfferInr)}*`,
    "",
    `_${OFFER_DISCLAIMER}_`,
  ].join("\n");
}
