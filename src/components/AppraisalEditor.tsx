"use client";

import {
  EMPTY_GRADING,
  KEY_REASONS,
  KEY_STATUSES,
  GRADE_SCALE,
  PAGE_QUALITIES,
  gradeLabel,
  COMIC_LANGUAGES,
  EDITION_TYPES,
  FORMATS,
  MARKET_REGIONS,
  PUBLISHERS,
  type ComicAppraisal,
} from "@/lib/schema";

const input =
  "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-300";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function LinesField({
  label,
  value,
  onChange,
  rows = 2,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  rows?: number;
}) {
  return (
    <Row label={label}>
      <textarea
        rows={rows}
        className={input}
        value={value.join("\n")}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        onBlur={(e) => onChange(e.target.value.split("\n").map((l) => l.trim()).filter(Boolean))}
      />
    </Row>
  );
}

/** Form for correcting any AI-generated appraisal field. */
export default function AppraisalEditor({
  value,
  onChange,
}: {
  value: ComicAppraisal;
  onChange: (next: ComicAppraisal) => void;
}) {
  const set = <K extends keyof ComicAppraisal>(k: K, v: ComicAppraisal[K]) =>
    onChange({ ...value, [k]: v });

  const grading = { ...EMPTY_GRADING, ...(value.grading ?? {}) };
  const setGrading = (patch: Partial<typeof grading>) =>
    onChange({ ...value, grading: { ...grading, ...patch } });

  const select = <T extends string>(
    k: keyof ComicAppraisal,
    options: readonly T[],
    current: T,
  ) => (
    <select
      className={input}
      value={current}
      onChange={(e) => set(k, e.target.value as never)}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );

  // Editing INR drops the AI's USD figures so USD is always derived from INR × FX rate.
  const setFmv = (k: "low" | "mid" | "high", n: number) =>
    onChange({
      ...value,
      estimated_raw_fmv_inr: { ...value.estimated_raw_fmv_inr, [k]: Math.max(0, n) },
      estimated_raw_fmv_usd: undefined,
    });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Row label="Title (English)">
          <input className={input} value={value.title_english} onChange={(e) => set("title_english", e.target.value)} />
        </Row>
        <Row label="Title (Hindi / original script)">
          <input className={input} value={value.title_original_script} onChange={(e) => set("title_original_script", e.target.value)} />
        </Row>
        <Row label="Character / Series">
          <input className={input} value={value.character_or_series ?? ""} onChange={(e) => set("character_or_series", e.target.value)} />
        </Row>
        <Row label="Issue #">
          <input className={input} value={value.issue_number} onChange={(e) => set("issue_number", e.target.value)} />
        </Row>
        <Row label="Region">{select("market_region", MARKET_REGIONS, value.market_region)}</Row>
        <Row label="Publisher">{select("publisher", PUBLISHERS, value.publisher)}</Row>
        <Row label="Language">{select("language", COMIC_LANGUAGES, value.language)}</Row>
        <Row label="Format">{select("format", FORMATS, value.format)}</Row>
        <Row label="Edition type">{select("edition_type", EDITION_TYPES, value.edition_type)}</Row>
        <Row label="UPC / ISBN">
          <input className={input} value={value.upc_or_isbn} onChange={(e) => set("upc_or_isbn", e.target.value)} />
        </Row>
        <Row label="Printed cover price">
          <input className={input} value={value.printed_cover_price} onChange={(e) => set("printed_cover_price", e.target.value)} />
        </Row>
        <Row label="Era / year">
          <input className={input} value={value.estimated_era} onChange={(e) => set("estimated_era", e.target.value)} />
        </Row>
        <Row label="Confidence (0–1)">
          <input
            type="number"
            min={0}
            max={1}
            step={0.05}
            className={input}
            value={value.confidence_score}
            onChange={(e) => set("confidence_score", Math.min(1, Math.max(0, Number(e.target.value) || 0)))}
          />
        </Row>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input
          type="checkbox"
          className="h-4 w-4 accent-amber-500"
          checked={value.is_likely_reprint}
          onChange={(e) => set("is_likely_reprint", e.target.checked)}
        />
        Likely reprint / facsimile
      </label>

      <LinesField label="Reprint clues (one per line)" value={value.reprint_clues} onChange={(v) => set("reprint_clues", v)} rows={3} />

      <div className="grid grid-cols-2 gap-2">
        <Row label="Publication year">
          <input className={input} value={value.publication_year ?? ""} onChange={(e) => set("publication_year", e.target.value)} />
        </Row>
        <Row label="Story title">
          <input className={input} value={value.story_title ?? ""} onChange={(e) => set("story_title", e.target.value)} />
        </Row>
      </div>
      <LinesField label="Creators (one per line, “Name — role”)" value={value.creators ?? []} onChange={(v) => set("creators", v)} />
      <LinesField label="First appearances (one per line)" value={value.first_appearances ?? []} onChange={(v) => set("first_appearances", v)} />

      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-2">
        <legend className="px-1 text-xs font-semibold text-slate-600">Grading parameters</legend>
        <div className="grid grid-cols-2 gap-2">
          <Row label={`Estimated grade (CGC scale)${grading.estimated_grade && gradeLabel(grading.estimated_grade) ? " — " + gradeLabel(grading.estimated_grade) : ""}`}>
            <select className={input} value={grading.estimated_grade} onChange={(e) => setGrading({ estimated_grade: e.target.value })}>
              <option value="">Not graded</option>
              {GRADE_SCALE.map((g) => (
                <option key={g.grade} value={g.grade}>{g.grade} — {g.abbr} {g.name}</option>
              ))}
            </select>
          </Row>
          <Row label="Page quality">
            <select className={input} value={grading.page_quality} onChange={(e) => setGrading({ page_quality: e.target.value })}>
              <option value="">Not visible</option>
              {PAGE_QUALITIES.map((q) => (
                <option key={q.value} value={q.value}>{q.value}</option>
              ))}
            </select>
          </Row>
        </div>
        <LinesField label="Defects (one per line)" value={grading.defects} onChange={(v) => setGrading({ defects: v })} />
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-amber-500"
            checked={grading.restoration_suspected}
            onChange={(e) => setGrading({ restoration_suspected: e.target.checked })}
          />
          Restoration suspected
        </label>
        {grading.restoration_suspected && (
          <input
            className={input}
            placeholder="Restoration notes (type, quality A/B/C, amount)"
            value={grading.restoration_notes}
            onChange={(e) => setGrading({ restoration_notes: e.target.value })}
          />
        )}
      </fieldset>

      <fieldset className="space-y-2 rounded-lg border border-amber-200 p-2">
        <legend className="px-1 text-xs font-semibold text-amber-700">🔑 Key issue</legend>
        <Row label="Status">{select("key_issue_status", KEY_STATUSES, value.key_issue_status ?? "Not Key")}</Row>
        <div className="flex flex-wrap gap-1">
          {KEY_REASONS.map((r) => {
            const on = (value.key_issue_reasons ?? []).includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() =>
                  set(
                    "key_issue_reasons",
                    on ? value.key_issue_reasons.filter((x) => x !== r) : [...(value.key_issue_reasons ?? []), r],
                  )
                }
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  on ? "border-amber-500 bg-amber-500 text-white" : "border-slate-300 bg-white text-slate-600"
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </fieldset>

      <Row label="Key issue notes">
        <textarea rows={2} className={input} value={value.key_issue_notes} onChange={(e) => set("key_issue_notes", e.target.value)} />
      </Row>

      <div>
        <p className="mb-0.5 text-xs font-medium text-slate-500">Raw value (₹) — USD is derived from the FX rate</p>
        <div className="grid grid-cols-3 gap-2">
          {(["low", "mid", "high"] as const).map((k) => (
            <Row key={k} label={k}>
              <input
                type="number"
                min={0}
                step={10}
                className={input}
                value={value.estimated_raw_fmv_inr[k]}
                onChange={(e) => setFmv(k, Number(e.target.value) || 0)}
              />
            </Row>
          ))}
        </div>
      </div>
    </div>
  );
}
