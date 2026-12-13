"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChatFocus } from "./ChatWidget";
import {
  gradeLabel,
  parseAppraisalJson,
  type CatalogComic,
  type ComicAppraisal,
  type ComicCondition,
  type DisplayCurrency,
} from "@/lib/schema";
import { findDuplicateInCatalog } from "@/lib/storage";
import {
  OFFER_DISCLAIMER,
  calculateBuyOffer,
  formatMoney,
  formatWhatsAppSlip,
} from "@/lib/pricing";
import AppraisalEditor from "./AppraisalEditor";
import {
  AnalyzeButton,
  Badge,
  ConditionSelector,
  CopyPromptButton,
  CoverDropzone,
  lookupIssue,
} from "./shared";

export type GraderMode = "catalog" | "prospective";

type Props = {
  catalog: CatalogComic[];
  currency: DisplayCurrency;
  usdRate: number;
  mode: GraderMode;
  onModeChange: (m: GraderMode) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSave: (c: {
    imageDataUrl?: string;
    condition: ComicCondition;
    appraisal: ComicAppraisal;
  }) => string | null;
  /** Persist corrections made to a catalog comic's appraisal. */
  onUpdateAppraisal: (id: string, appraisal: ComicAppraisal) => void;
  /** Tells the chat widget which cover is on screen. */
  onFocusChange?: (f: ChatFocus | null) => void;
};

function Slider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="font-bold text-amber-600">{value}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber-500"
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <div className="text-sm font-semibold text-slate-900">{children}</div>
    </div>
  );
}

export default function GraderTab({
  catalog,
  currency,
  usdRate,
  mode,
  onModeChange,
  selectedId,
  onSelect,
  onSave,
  onUpdateAppraisal,
  onFocusChange,
}: Props) {
  const [search, setSearch] = useState("");
  const [cashPct, setCashPct] = useState(40);
  const [creditPct, setCreditPct] = useState(55);

  // Prospective intake
  const [image, setImage] = useState<string | undefined>();
  const [analysisImage, setAnalysisImage] = useState<string | undefined>();
  const [json, setJson] = useState("");
  const [loaded, setLoaded] = useState<ComicAppraisal | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [prospectiveCondition, setProspectiveCondition] = useState<ComicCondition>("Good");
  const [overrides, setOverrides] = useState<Record<string, ComicCondition>>({});
  const [copied, setCopied] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const selected = catalog.find((c) => c.id === selectedId) ?? null;
  const isCatalog = mode === "catalog";

  const appraisal = isCatalog ? selected?.appraisal ?? null : loaded;
  const coverImage = isCatalog ? selected?.imageDataUrl : image;
  const condition: ComicCondition = isCatalog
    ? (selected && (overrides[selected.id] ?? selected.condition)) || "Good"
    : prospectiveCondition;

  function setCondition(c: ComicCondition) {
    if (isCatalog && selected) setOverrides((o) => ({ ...o, [selected.id]: c }));
    else setProspectiveCondition(c);
  }

  const duplicate = useMemo(
    () =>
      !isCatalog && loaded
        ? findDuplicateInCatalog(catalog, loaded.title_english, loaded.issue_number, loaded.publisher)
        : undefined,
    [isCatalog, loaded, catalog],
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter(
      (c) =>
        !q ||
        c.appraisal.title_english.toLowerCase().includes(q) ||
        c.appraisal.title_original_script.toLowerCase().includes(q) ||
        c.appraisal.issue_number.toLowerCase().includes(q),
    );
  }, [catalog, search]);

  function analyze() {
    const r = parseAppraisalJson(json);
    if (r.ok) {
      setLoaded(r.data);
      setParseErrors([]);
      setSaveMsg(null);
    } else {
      setLoaded(null);
      setParseErrors(r.errors);
    }
  }

  const offer = appraisal
    ? calculateBuyOffer(appraisal.estimated_raw_fmv_inr.mid, cashPct, creditPct)
    : null;
  async function runLookup() {
    if (!appraisal) return;
    setLookupBusy(true);
    setLookupError("");
    try {
      const next = await lookupIssue(appraisal);
      if (isCatalog && selected) onUpdateAppraisal(selected.id, next);
      else setLoaded(next);
    } catch (e) {
      setLookupError(e instanceof Error ? e.message : "Lookup failed.");
    } finally {
      setLookupBusy(false);
    }
  }

  const cashOfferInr = offer?.cashOfferInr ?? 0;
  const creditOfferInr = offer?.creditOfferInr ?? 0;
  useEffect(() => {
    onFocusChange?.(
      appraisal
        ? {
            appraisal,
            condition,
            imageDataUrl: coverImage,
            cashOfferInr,
            creditOfferInr,
            cashPct,
            creditPct,
            source: isCatalog ? "catalog" : "prospective",
          }
        : null,
    );
  }, [appraisal, condition, coverImage, cashOfferInr, creditOfferInr, cashPct, creditPct, isCatalog, onFocusChange]);
  const m = (inr: number) => formatMoney(inr, currency, usdRate);
  const fmvUsd = (inr: number) => formatMoney(inr, "USD", usdRate);

  async function copySlip() {
    if (!appraisal || !offer) return;
    await navigator.clipboard.writeText(
      formatWhatsAppSlip(appraisal, condition, offer.cashOfferInr, offer.creditOfferInr, currency, usdRate),
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function saveProspective() {
    if (!loaded) return;
    const err = onSave({ imageDataUrl: image, condition: prospectiveCondition, appraisal: loaded });
    setSaveMsg(err ? { ok: false, text: err } : { ok: true, text: "Saved to My Catalog ✓" });
  }

  const tabBtn = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
      active ? "bg-slate-900 text-white shadow" : "text-slate-600 hover:bg-slate-200"
    }`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
      {/* LEFT: intake */}
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          <button className={tabBtn(isCatalog)} onClick={() => onModeChange("catalog")}>From My Catalog</button>
          <button className={tabBtn(!isCatalog)} onClick={() => onModeChange("prospective")}>Prospective Purchase</button>
        </div>

        {isCatalog ? (
          catalog.length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
              Your catalog is empty. Add comics in the <b>My Catalog</b> tab first, or switch to <b>Prospective Purchase</b>.
            </p>
          ) : (
            <div className="space-y-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your comics…"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
              />
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {filteredCatalog.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => onSelect(c.id)}
                      className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left ${
                        c.id === selectedId ? "border-amber-500 bg-amber-50" : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {c.imageDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.imageDataUrl} alt="" className="h-12 w-9 rounded object-cover" />
                      ) : (
                        <span className="flex h-12 w-9 items-center justify-center rounded bg-slate-100">📕</span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-900">{c.appraisal.title_english}</span>
                        <span className="block text-xs text-slate-500">{c.appraisal.issue_number}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {filteredCatalog.length === 0 && <li className="p-2 text-sm text-slate-500">No matches.</li>}
              </ul>
            </div>
          )
        ) : (
          <div className="space-y-3">
            <CoverDropzone image={image} onImage={setImage} onAnalysisImage={setAnalysisImage} />
            <AnalyzeButton
              analysisImage={analysisImage}
              onResult={(a) => {
                setLoaded(a);
                setParseErrors([]);
                setSaveMsg(null);
              }}
            />
            <details className="rounded-lg border border-slate-200 p-2">
              <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                Or paste JSON from Claude / Gemini chat
              </summary>
              <div className="mt-2 space-y-3">
            <CopyPromptButton />
            <textarea
              value={json}
              onChange={(e) => setJson(e.target.value)}
              rows={7}
              placeholder="Paste Chat JSON here (``` fences are stripped automatically)…"
              className="w-full rounded-lg border border-slate-300 p-2 font-mono text-xs focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
            />
            {parseErrors.length > 0 && (
              <ul className="max-h-32 list-disc overflow-auto rounded-lg bg-red-50 p-2 pl-6 text-xs text-red-700">
                {parseErrors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}
            <button
              onClick={analyze}
              disabled={!json.trim()}
              className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-white shadow enabled:hover:bg-amber-600 disabled:opacity-40"
            >
              Analyze &amp; Load Appraisal
            </button>
              </div>
            </details>
          </div>
        )}

        <div>
          <h3 className="mb-1 text-sm font-semibold text-slate-700">Condition</h3>
          <ConditionSelector value={condition} onChange={setCondition} />
        </div>

        {appraisal && (
          <details className="rounded-lg border border-slate-200 p-2">
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">
              ✏️ Edit appraisal details
            </summary>
            <p className="mt-1 text-xs text-slate-500">
              {isCatalog ? "Changes are saved to your catalog." : "Changes apply to this prospective appraisal."}
            </p>
            <div className="mt-2">
              <AppraisalEditor
                value={appraisal}
                onChange={(next) => {
                  if (isCatalog && selected) onUpdateAppraisal(selected.id, next);
                  else setLoaded(next);
                }}
              />
            </div>
          </details>
        )}

        <div className="space-y-3">
          <Slider label="Cash / Target Buy %" value={cashPct} min={20} max={85} onChange={setCashPct} />
          <Slider label="Store Credit / Fair Ceiling %" value={creditPct} min={30} max={95} onChange={setCreditPct} />
        </div>
      </div>

      {/* RIGHT: appraisal */}
      <div className="space-y-4">
        {!appraisal || !offer ? (
          <div className="flex h-64 items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 text-center text-sm text-slate-500">
            {isCatalog ? "Pick a comic from your catalog to appraise." : "Upload a cover, paste the chat JSON, and click Analyze."}
          </div>
        ) : (
          <>
            {duplicate && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                ⚠️ Already in My Catalog (Condition: {duplicate.condition})
              </div>
            )}

            {/* Identification */}
            <section className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              {coverImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverImage} alt="Cover" className="h-52 w-36 shrink-0 rounded object-cover shadow" />
              ) : (
                <div className="flex h-52 w-36 shrink-0 items-center justify-center rounded bg-slate-100 text-4xl">📕</div>
              )}
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {appraisal.title_english} <span className="text-slate-500">{appraisal.issue_number}</span>
                  </h2>
                  {appraisal.title_original_script && (
                    <p className="text-lg text-slate-700">{appraisal.title_original_script}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge tone={appraisal.market_region === "India" ? "amber" : "blue"}>{appraisal.market_region}</Badge>
                    <Badge>{appraisal.publisher}</Badge>
                    <Badge tone="violet">{appraisal.language}</Badge>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Format">{appraisal.format}</Field>
                  <Field label="Edition">{appraisal.edition_type}</Field>
                  <Field label="Cover Price">{appraisal.printed_cover_price}</Field>
                  <Field label="Era">{appraisal.estimated_era}</Field>
                  <Field label="Confidence">{Math.round(appraisal.confidence_score * 100)}%</Field>
                  <Field label="Grade">
                    {appraisal.grading?.estimated_grade
                      ? `${appraisal.grading.estimated_grade} ${gradeLabel(appraisal.grading.estimated_grade)}`
                      : "Not estimated"}
                  </Field>
                  <Field label="Condition">{condition}</Field>
                </div>
                {(appraisal.publication_year || appraisal.story_title || (appraisal.creators ?? []).length > 0) && (
                  <div className="grid grid-cols-2 gap-3">
                    {appraisal.publication_year && <Field label="Year">{appraisal.publication_year}</Field>}
                    {appraisal.story_title && <Field label="Story">{appraisal.story_title}</Field>}
                    {(appraisal.creators ?? []).length > 0 && (
                      <div className="col-span-2">
                        <Field label="Creators">
                          {(appraisal.creators ?? []).map((c, i) => <div key={i}>{c}</div>)}
                        </Field>
                      </div>
                    )}
                  </div>
                )}
                {(appraisal.first_appearances ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {(appraisal.first_appearances ?? []).map((f, i) => (
                      <Badge key={i} tone="amber">🔑 1st appearance: {f}</Badge>
                    ))}
                  </div>
                )}
                {(appraisal.grading?.estimated_grade || appraisal.grading?.page_quality || (appraisal.grading?.defects ?? []).length > 0) && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-sky-700">Grading parameters</p>
                    <p className="text-sm font-bold text-sky-900">
                      {appraisal.grading.estimated_grade
                        ? `Est. grade ${appraisal.grading.estimated_grade} ${gradeLabel(appraisal.grading.estimated_grade)}`
                        : "Grade not estimated"}
                      {` • Condition: ${condition}`}
                      {appraisal.grading.page_quality && ` • ${appraisal.grading.page_quality} pages`}
                    </p>
                    {appraisal.grading.defects.length > 0 && (
                      <p className="text-xs text-sky-800">Defects: {appraisal.grading.defects.join(", ")}</p>
                    )}
                    {appraisal.grading.restoration_suspected && (
                      <p className="mt-1 text-xs font-semibold text-red-700">
                        ⚠️ Restoration suspected{appraisal.grading.restoration_notes ? `: ${appraisal.grading.restoration_notes}` : ""}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] italic text-sky-700">AI estimate from a cover photo using the CGC standard scale — not an official grade.</p>
                  </div>
                )}
                <div className="rounded-lg bg-slate-100 px-3 py-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">UPC / ISBN</p>
                  <p className="font-mono text-sm text-slate-900">{appraisal.upc_or_isbn}</p>
                </div>
              </div>
            </section>

            {/* Reprint banner */}
            {appraisal.is_likely_reprint ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3">
                <p className="font-bold text-red-800">⚠️ Reprint / Facsimile Risk</p>
                {appraisal.reprint_clues.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-sm text-red-700">
                    {appraisal.reprint_clues.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                )}
              </div>
            ) : (
              <div>
                <Badge tone="green">✓ Likely Original Print</Badge>
              </div>
            )}

            {appraisal.key_issue_status && appraisal.key_issue_status !== "Not Key" && (
              <div
                className={`rounded-xl border p-3 ${
                  appraisal.key_issue_status === "Key Issue"
                    ? "border-amber-400 bg-amber-100"
                    : "border-amber-200 bg-amber-50"
                }`}
              >
                <p className="font-bold text-amber-900">
                  🔑 {appraisal.key_issue_status === "Key Issue" ? "Key Issue" : "Possible Key Issue — verify before paying a premium"}
                </p>
                {(appraisal.key_issue_reasons ?? []).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {appraisal.key_issue_reasons.map((r) => (
                      <Badge key={r} tone="amber">{r}</Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={runLookup}
                  disabled={lookupBusy}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {lookupBusy ? "Searching Google…" : appraisal.lookup_done ? "🔎 Look up again" : "🔎 Look up issue details (Google)"}
                </button>
                <p className="text-xs text-indigo-900">
                  Finds real plot events, creators, first appearances and key status. Best for US comics.
                </p>
              </div>
              {lookupError && <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">{lookupError}</p>}
              {(appraisal.issue_highlights ?? []).length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">Issue highlights</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-800">
                    {appraisal.issue_highlights.map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                </div>
              )}
              {(appraisal.lookup_sources ?? []).length > 0 && (
                <p className="mt-2 text-[11px] text-slate-600">
                  Sources:{" "}
                  {appraisal.lookup_sources.map((src, i) => (
                    <a key={i} href={src.url} target="_blank" rel="noreferrer" className="mr-2 text-indigo-700 underline">
                      {src.title}
                    </a>
                  ))}
                </p>
              )}
            </section>

            {appraisal.key_issue_notes && appraisal.key_issue_notes !== "None" && (
              <div className="rounded-xl border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-slate-800">
                <p className="mb-0.5 text-xs font-bold uppercase tracking-wide text-amber-700">Key Issue Notes</p>
                {appraisal.key_issue_notes}
              </div>
            )}

            {/* Offer slip */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Valuation &amp; Buy-Offer Slip</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                {(["low", "mid", "high"] as const).map((k) => {
                  const inr = appraisal.estimated_raw_fmv_inr[k];
                  const usd = appraisal.estimated_raw_fmv_usd?.[k];
                  return (
                    <div
                      key={k}
                      className={`rounded-lg p-2 ${k === "mid" ? "bg-amber-100 ring-2 ring-amber-400" : "bg-slate-100"}`}
                    >
                      <p className="text-xs font-medium uppercase text-slate-500">{k}</p>
                      <p className="font-bold text-slate-900">₹{Math.round(inr).toLocaleString("en-IN")}</p>
                      <p className="text-xs text-slate-600">
                        {usd !== undefined ? `$${Math.round(usd).toLocaleString("en-US")}` : fmvUsd(inr)}
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900 p-3 text-white">
                  <p className="text-xs uppercase tracking-wide text-slate-300">Cash / Target Buy ({cashPct}%)</p>
                  <p className="text-2xl font-bold text-amber-400">{m(offer.cashOfferInr)}</p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3 text-white">
                  <p className="text-xs uppercase tracking-wide text-slate-300">Store Credit / Ceiling ({creditPct}%)</p>
                  <p className="text-2xl font-bold text-amber-400">{m(offer.creditOfferInr)}</p>
                </div>
              </div>
              <p className="mt-3 text-xs italic text-slate-500">{OFFER_DISCLAIMER}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={copySlip}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                >
                  {copied ? "✓ Copied!" : "Copy Offer Slip"}
                </button>
                {!isCatalog && (
                  <button
                    onClick={saveProspective}
                    disabled={saveMsg?.ok}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50"
                  >
                    Save to My Catalog
                  </button>
                )}
                {saveMsg && (
                  <span className={`text-sm ${saveMsg.ok ? "text-emerald-700" : "text-red-600"}`}>{saveMsg.text}</span>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
