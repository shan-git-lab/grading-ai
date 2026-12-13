"use client";

import { useRef, useState } from "react";
import {
  type CatalogComic,
  type ComicAppraisal,
  type ComicCondition,
  characterOf,
} from "@/lib/schema";
import { compressCoverImage, cropImage, findDuplicateInCatalog } from "@/lib/storage";
import AppraisalEditor from "./AppraisalEditor";
import { Badge, ConditionSelector, analyzeImage, detectComics } from "./shared";

const MAX_PER_BATCH = 30;
const CONCURRENCY = 2; // stay friendly to free-tier rate limits

type Item = {
  id: string;
  fileName: string;
  thumb?: string;
  big?: string; // higher-res copy for analysis (not stored)
  file?: File; // original photo, so a failed photo can be reprocessed
  group?: string; // set for books split out of one group photo
  pos?: number; // reading-order position inside that group photo
  status: "preparing" | "detecting" | "queued" | "analyzing" | "done" | "error";
  error?: string;
  appraisal?: ComicAppraisal;
  condition: ComicCondition;
};

type SavePayload = {
  imageDataUrl?: string;
  condition: ComicCondition;
  appraisal: ComicAppraisal;
};

const issueNum = (issue: string): number | null => {
  const m = issue.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
};
const seriesKey = (a: ComicAppraisal) =>
  `${a.publisher}|${a.title_english.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;

/**
 * Books split from one group photo usually run in order (e.g. #276–#283 left to right).
 * Find the dominant "issue minus position" pattern in each series and flag books that
 * break it, suggesting the number that would fit.
 */
function issueWarnings(items: Item[]): Record<string, number> {
  const out: Record<string, number> = {};
  const buckets = new Map<string, Item[]>();
  for (const it of items) {
    if (!it.group || it.pos === undefined || it.status !== "done" || !it.appraisal) continue;
    const key = `${it.group}|${seriesKey(it.appraisal)}`;
    buckets.set(key, [...(buckets.get(key) ?? []), it]);
  }
  for (const list of buckets.values()) {
    const nums = list.map((it) => ({ it, n: issueNum(it.appraisal!.issue_number) }));
    const known = nums.filter((x): x is { it: Item; n: number } => x.n !== null);
    if (known.length < 3) continue;
    // Dominant offset = (issue - position) shared by the most books (within ±3).
    const offsets = known.map((x) => x.n - x.it.pos!);
    let best = offsets[0];
    let bestCount = 0;
    for (const o of offsets) {
      const count = offsets.filter((p) => Math.abs(p - o) <= 3).length;
      if (count > bestCount) {
        best = o;
        bestCount = count;
      }
    }
    if (bestCount < Math.max(3, Math.ceil(known.length / 2))) continue;
    for (const { it, n } of nums) {
      const expected = best + it.pos!;
      if (expected < 1) continue;
      if (n === null || Math.abs(n - expected) > 3) out[it.id] = expected;
    }
  }
  return out;
}

export default function BatchAddDrawer({
  catalog,
  onSave,
  onClose,
}: {
  catalog: CatalogComic[];
  onSave: (c: SavePayload) => string | null;
  onClose: () => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const active = useRef(0);
  const waiting = useRef<(() => void)[]>([]);

  const patch = (id: string, p: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));

  async function acquire() {
    if (active.current < CONCURRENCY) {
      active.current++;
      return;
    }
    await new Promise<void>((r) => waiting.current.push(r));
  }
  function release() {
    const next = waiting.current.shift();
    if (next) next(); // slot is handed over, active count unchanged
    else active.current--;
  }

  /** Appraise ONE comic photo (a whole single-comic photo, or one crop from a group photo). */
  async function analyze(id: string, big: string) {
    patch(id, { status: "queued", error: undefined });
    await acquire();
    patch(id, { status: "analyzing" });
    try {
      const found = await analyzeImage(big);
      if (found.length === 0) throw new Error("No comic found in this photo.");
      patch(id, { status: "done", appraisal: found[0].appraisal });
    } catch (e) {
      patch(id, { status: "error", error: e instanceof Error ? e.message : "Analysis failed." });
    } finally {
      release();
    }
  }

  /**
   * Detect first, then analyse: one book -> appraise the photo; several books ->
   * crop each from the full-resolution photo and appraise every crop on its own.
   */
  async function processFile(id: string, file: File) {
    patch(id, { status: "preparing", error: undefined });
    try {
      const [thumb, mid] = await Promise.all([
        compressCoverImage(file),
        compressCoverImage(file, 2048, 0.85),
      ]);
      patch(id, { thumb, big: mid, status: "detecting" });

      await acquire();
      let boxes;
      try {
        boxes = await detectComics(mid);
      } finally {
        release();
      }
      if (boxes.length === 0) throw new Error("No comic found in this photo.");
      if (boxes.length === 1) {
        await analyze(id, mid);
        return;
      }

      const huge = await compressCoverImage(file, 3000, 0.9);
      const crops = await Promise.all(
        boxes.map(async (b) => {
          try {
            const [bigCrop, thumbCrop] = await Promise.all([
              cropImage(huge, b, 1200, 0.88),
              cropImage(huge, b, 420, 0.75),
            ]);
            return { bigCrop, thumbCrop };
          } catch {
            return null;
          }
        }),
      );
      const fresh: Item[] = [];
      crops.forEach((c, n) => {
        if (!c) return;
        fresh.push({
          id: crypto.randomUUID(),
          fileName: `${file.name} • comic ${n + 1} of ${boxes.length}`,
          thumb: c.thumbCrop,
          big: c.bigCrop,
          group: id,
          pos: n,
          status: "queued",
          condition: "Good",
        });
      });
      if (fresh.length === 0) throw new Error("Could not separate the comics in this photo.");
      setItems((prev) => prev.flatMap((i) => (i.id === id ? fresh : [i])));
      await Promise.all(fresh.map((f) => analyze(f.id, f.big!)));
    } catch (e) {
      patch(id, { status: "error", error: e instanceof Error ? e.message : "Could not process this photo." });
    }
  }

  function addFiles(fileList: FileList | File[] | null) {
    const files = Array.from(fileList ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    const room = MAX_PER_BATCH - items.length;
    const chosen = files.slice(0, Math.max(0, room));
    const fresh: Item[] = chosen.map((f) => ({
      id: crypto.randomUUID(),
      fileName: f.name,
      file: f,
      status: "preparing",
      condition: "Good",
    }));
    setItems((prev) => [...prev, ...fresh]);
    fresh.forEach((it) => void processFile(it.id, it.file!));
  }

  function saveAll() {
    setSaveError(null);
    const saved = new Set<string>();
    for (const it of items) {
      if (it.status !== "done" || !it.appraisal) continue;
      const err = onSave({ imageDataUrl: it.thumb, condition: it.condition, appraisal: it.appraisal });
      if (err) {
        setSaveError(`${err} (${saved.size} saved before stopping.)`);
        break;
      }
      saved.add(it.id);
    }
    const remaining = items.filter((i) => !saved.has(i.id));
    setItems(remaining);
    if (remaining.length === 0) onClose();
  }

  const warnings = issueWarnings(items);
  const done = items.filter((i) => i.status === "done");
  const busy = items.some((i) => ["preparing", "detecting", "queued", "analyzing"].includes(i.status));

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/50" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-2xl flex-col bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <h2 className="text-lg font-bold text-slate-900">Add Multiple Comics</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900" aria-label="Close">✕</button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
              drag ? "border-amber-500 bg-amber-50" : "border-slate-300 bg-white hover:border-amber-400"
            }`}
          >
            <p className="text-2xl">📷</p>
            <p className="font-semibold text-slate-800">Drop several cover photos, or click to choose</p>
            <p className="text-xs text-slate-500">
              Up to {MAX_PER_BATCH} photos at a time. A photo with several comics laid out together is detected, split, and each book is analysed separately.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {items.map((it) => {
            const a = it.appraisal;
            const dup = a
              ? findDuplicateInCatalog(catalog, a.title_english, a.issue_number, a.publisher)
              : undefined;
            return (
              <div key={it.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex gap-3">
                  {it.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.thumb} alt="" className="h-28 w-20 shrink-0 rounded object-cover" />
                  ) : (
                    <div className="flex h-28 w-20 shrink-0 items-center justify-center rounded bg-slate-100">⏳</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs text-slate-400">{it.fileName}</p>
                      <button
                        onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}
                        className="text-xs text-slate-400 hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                    {it.status === "done" && a ? (
                      <>
                        <h3 className="truncate font-bold text-slate-900">
                          {a.title_english} <span className="text-slate-500">{a.issue_number}</span>
                        </h3>
                        {a.title_original_script && <p className="truncate text-sm text-slate-600">{a.title_original_script}</p>}
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone={a.market_region === "India" ? "amber" : "blue"}>{a.market_region}</Badge>
                          <Badge>{a.publisher}</Badge>
                          <Badge tone="violet">{characterOf(a)}</Badge>
                          <Badge tone={a.is_likely_reprint ? "red" : "green"}>
                            {a.is_likely_reprint ? "Likely Reprint" : a.edition_type}
                          </Badge>
                          {a.grading?.estimated_grade && <Badge tone="blue">Grade {a.grading.estimated_grade}</Badge>}
                          {a.key_issue_status === "Key Issue" && <Badge tone="amber">🔑 Key Issue</Badge>}
                          {a.key_issue_status === "Possible Key" && <Badge>🔑 Possible Key</Badge>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Mid ₹{Math.round(a.estimated_raw_fmv_inr.mid).toLocaleString("en-IN")} • confidence{" "}
                          {Math.round(a.confidence_score * 100)}%
                        </p>
                        {warnings[it.id] !== undefined && (
                          <div className="mt-1 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
                            ⚠️ Issue “{a.issue_number}” breaks the numbering of the neighbouring books — likely{" "}
                            <b>#{warnings[it.id]}</b>.{" "}
                            <button
                              onClick={() =>
                                patch(it.id, { appraisal: { ...a, issue_number: String(warnings[it.id]) } })
                              }
                              className="rounded border border-amber-400 bg-white px-1.5 py-0.5 font-semibold hover:bg-amber-100"
                            >
                              Use {warnings[it.id]}
                            </button>
                          </div>
                        )}
                        {dup && (
                          <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                            ⚠️ Already in My Catalog (Condition: {dup.condition})
                          </p>
                        )}
                      </>
                    ) : it.status === "error" ? (
                      <div className="mt-1">
                        <p className="rounded bg-red-50 p-2 text-xs text-red-700">{it.error}</p>
                        {(it.big || it.file) && (
                          <button
                            onClick={() => (it.file ? processFile(it.id, it.file) : analyze(it.id, it.big!))}
                            className="mt-1 rounded border border-slate-300 px-2 py-1 text-xs font-semibold hover:border-amber-400"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="mt-3 animate-pulse text-sm font-medium text-slate-600">
                        {it.status === "queued"
                          ? "Waiting in queue…"
                          : it.status === "analyzing"
                            ? "Analysing…"
                            : it.status === "detecting"
                              ? "Finding the books in this photo…"
                              : "Preparing photo…"}
                      </p>
                    )}
                  </div>
                </div>

                {it.status === "done" && a && (
                  <div className="mt-3 space-y-2">
                    <ConditionSelector value={it.condition} onChange={(c) => patch(it.id, { condition: c })} />
                    <details className="rounded-lg border border-slate-200 p-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-600">✏️ Review &amp; edit details</summary>
                      <div className="mt-2">
                        <AppraisalEditor value={a} onChange={(next) => patch(it.id, { appraisal: next })} />
                      </div>
                    </details>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="space-y-2 border-t border-slate-200 bg-white p-4">
          {Object.keys(warnings).length > 0 && (
            <p className="text-xs font-medium text-amber-800">
              ⚠️ {Object.keys(warnings).length} book(s) have an issue number that looks off — please check before saving.
            </p>
          )}
          {saveError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{saveError}</p>}
          <button
            disabled={done.length === 0}
            onClick={saveAll}
            className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-white shadow enabled:hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? `Save ${done.length} ready (others still processing…)` : `Save ${done.length} to My Catalog`}
          </button>
        </div>
      </aside>
    </div>
  );
}
