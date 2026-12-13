"use client";

import { useMemo, useState } from "react";
import {
  PUBLISHERS,
  characterOf,
  gradeLabel,
  type CatalogComic,
  type ComicAppraisal,
  type ComicCondition,
  type DisplayCurrency,
} from "@/lib/schema";
import { formatMoney } from "@/lib/pricing";
import AppraisalEditor from "./AppraisalEditor";
import BatchAddDrawer from "./BatchAddDrawer";
import {
  AnalyzeButton,
  Badge,
  ConditionSelector,
  CopyPromptButton,
  CoverDropzone,
  JsonPasteBox,
  checkKeyIssue,
} from "./shared";

type Props = {
  catalog: CatalogComic[];
  currency: DisplayCurrency;
  usdRate: number;
  onSave: (c: {
    imageDataUrl?: string;
    condition: ComicCondition;
    notes?: string;
    appraisal: ComicAppraisal;
  }) => string | null;
  onDelete: (id: string) => void;
  onOpenInGrader: (id: string) => void;
  onUpdateAppraisal: (id: string, appraisal: ComicAppraisal) => void;
  /** Save edits made to a catalogued comic (details, condition, notes). */
  onUpdateComic: (id: string, patch: { condition: ComicCondition; notes: string; appraisal: ComicAppraisal }) => void;
};

/** Modal for editing everything about a catalogued comic; changes are saved only when you press Save. */
function EditComicModal({
  comic,
  onSave,
  onClose,
}: {
  comic: CatalogComic;
  onSave: (patch: { condition: ComicCondition; notes: string; appraisal: ComicAppraisal }) => void;
  onClose: () => void;
}) {
  const [appraisal, setAppraisal] = useState<ComicAppraisal>(comic.appraisal);
  const [condition, setCondition] = useState<ComicCondition>(comic.condition);
  const [notes, setNotes] = useState(comic.notes ?? "");
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="my-6 w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="font-bold text-slate-900">
            Edit {comic.appraisal.title_english} {comic.appraisal.issue_number}
          </h2>
          <button onClick={onClose} aria-label="Close" className="ml-auto text-xl leading-none text-slate-500 hover:text-slate-900">
            ✕
          </button>
        </div>
        <div className="space-y-4 p-5">
          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-700">Condition</h3>
            <ConditionSelector value={condition} onChange={setCondition} />
          </div>
          <label className="block">
            <span className="mb-0.5 block text-sm font-semibold text-slate-700">My notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Where you bought it, what you paid, anything to remember…"
              className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </label>
          <AppraisalEditor value={appraisal} onChange={setAppraisal} />
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => onSave({ condition, notes, appraisal })}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600"
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

const selectCls =
  "rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-800 focus:border-amber-500 focus:outline-none";

export default function CatalogTab({
  catalog,
  currency,
  usdRate,
  onSave,
  onDelete,
  onOpenInGrader,
  onUpdateAppraisal,
  onUpdateComic,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("All");
  const [language, setLanguage] = useState("All");
  const [publisher, setPublisher] = useState("All");
  const [adding, setAdding] = useState(false);
  const [grouped, setGrouped] = useState(true);
  const [batching, setBatching] = useState(false);
  const [keyOnly, setKeyOnly] = useState(false);
  const [keyRun, setKeyRun] = useState<{ done: number; total: number; failed: number } | null>(null);

  const unchecked = catalog.filter((c) => !c.appraisal.key_checked);

  /** Review comics saved before key-issue flags existed (2 at a time, free-tier friendly). */
  async function runKeyCheck() {
    const todo = [...unchecked];
    if (!todo.length) return;
    const progress = { done: 0, total: todo.length, failed: 0 };
    setKeyRun({ ...progress });
    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        const c = todo[next++];
        try {
          onUpdateAppraisal(c.id, await checkKeyIssue(c.appraisal, c.imageDataUrl));
        } catch {
          progress.failed++;
        }
        progress.done++;
        setKeyRun({ ...progress });
      }
    };
    await Promise.all([worker(), worker()]);
    setKeyRun(null);
    if (progress.failed) alert(`${progress.failed} comic(s) could not be checked (Gemini busy or rate-limited). Click the button again to retry them.`);
  }

  // Add-comic form state
  const [image, setImage] = useState<string | undefined>();
  const [analysisImage, setAnalysisImage] = useState<string | undefined>();
  const [condition, setCondition] = useState<ComicCondition>("Good");
  const [notes, setNotes] = useState("");
  const [json, setJson] = useState("");
  const [parsed, setParsed] = useState<ComicAppraisal | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const total = catalog.reduce((s, c) => s + c.appraisal.estimated_raw_fmv_inr.mid, 0);
    const india = catalog.filter((c) => c.appraisal.market_region === "India").length;
    const reprints = catalog.filter((c) => c.appraisal.is_likely_reprint).length;
    return { total, india, intl: catalog.length - india, reprints, originals: catalog.length - reprints };
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((c) => {
      const a = c.appraisal;
      if (region !== "All" && a.market_region !== region) return false;
      if (language !== "All" && !a.language.startsWith(language)) return false;
      if (publisher !== "All" && a.publisher !== publisher) return false;
      if (keyOnly && (!a.key_issue_status || a.key_issue_status === "Not Key")) return false;
      if (!q) return true;
      return (
        a.title_english.toLowerCase().includes(q) ||
        a.title_original_script.toLowerCase().includes(q) ||
        characterOf(a).toLowerCase().includes(q) ||
        a.upc_or_isbn.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, region, language, publisher, keyOnly]);

  // Publisher -> Character -> Issue (issues sorted numerically).
  const groups = useMemo(() => {
    const issueNum = (c: CatalogComic) => {
      const n = parseFloat(c.appraisal.issue_number.replace(/[^0-9.]/g, ""));
      return Number.isNaN(n) ? Infinity : n;
    };
    const pubs = new Map<string, Map<string, CatalogComic[]>>();
    for (const c of filtered) {
      const pub = c.appraisal.publisher;
      const ch = characterOf(c.appraisal);
      if (!pubs.has(pub)) pubs.set(pub, new Map());
      const chars = pubs.get(pub)!;
      if (!chars.has(ch)) chars.set(ch, []);
      chars.get(ch)!.push(c);
    }
    return [...pubs.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([publisher, chars]) => ({
        publisher,
        count: [...chars.values()].reduce((n, l) => n + l.length, 0),
        characters: [...chars.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([character, comics]) => ({
            character,
            comics: comics.sort((x, y) => issueNum(x) - issueNum(y)),
          })),
      }));
  }, [filtered]);

  function resetForm() {
    setImage(undefined);
    setAnalysisImage(undefined);
    setCondition("Good");
    setNotes("");
    setJson("");
    setParsed(null);
    setSaveError(null);
  }

  function handleSave() {
    if (!parsed) return;
    const err = onSave({
      imageDataUrl: image,
      condition,
      notes: notes.trim() || undefined,
      appraisal: parsed,
    });
    if (err) {
      setSaveError(err);
      return;
    }
    resetForm();
    setAdding(false);
  }

  const m = (inr: number) => formatMoney(inr, currency, usdRate);

  const renderCard = (c: CatalogComic) => {
    const a = c.appraisal;
    return (
              <div key={c.id} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                {c.imageDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageDataUrl} alt={a.title_english} className="h-40 w-28 shrink-0 rounded object-cover" />
                ) : (
                  <div className="flex h-40 w-28 shrink-0 items-center justify-center rounded bg-slate-100 text-3xl">📕</div>
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <h3 className="truncate font-bold text-slate-900" title={a.title_english}>
                    {a.title_english} <span className="text-slate-500">{a.issue_number}</span>
                  </h3>
                  {a.title_original_script && (
                    <p className="truncate text-sm text-slate-600">{a.title_original_script}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge tone={a.market_region === "India" ? "amber" : "blue"}>{a.market_region}</Badge>
                    <Badge>{a.publisher}</Badge>
                    <Badge tone="violet">{a.language}</Badge>
                    <Badge tone={a.is_likely_reprint ? "red" : "green"}>
                      {a.is_likely_reprint ? "Likely Reprint" : a.edition_type}
                    </Badge>
                  </div>
                  {((a.key_issue_status && a.key_issue_status !== "Not Key") || a.grading?.estimated_grade || (a.first_appearances ?? []).length > 0) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {a.key_issue_status === "Key Issue" && <Badge tone="amber">🔑 Key Issue</Badge>}
                      {a.key_issue_status === "Possible Key" && <Badge tone="slate">🔑 Possible Key</Badge>}
                      {a.grading?.estimated_grade && (
                        <Badge tone="blue">{a.grading.estimated_grade} {gradeLabel(a.grading.estimated_grade).split(" ")[0]}</Badge>
                      )}
                      {(a.first_appearances ?? []).length > 0 && <Badge tone="amber">🔑 1st app.</Badge>}
                    </div>
                  )}
                  <p className="mt-2 text-sm text-slate-600">Condition: <b>{c.condition}</b></p>
                  <p className="text-sm text-slate-600">Mid FMV: <b className="text-slate-900">{m(a.estimated_raw_fmv_inr.mid)}</b></p>
                  <div className="mt-auto flex gap-2 pt-2">
                    <button
                      onClick={() => onOpenInGrader(c.id)}
                      className="flex-1 rounded-lg bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                    >
                      Open in Grader
                    </button>
                    <button
                      onClick={() => setEditingId(c.id)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Delete ${a.title_english} ${a.issue_number}?`)) onDelete(c.id);
                      }}
                      className="rounded-lg border border-red-200 px-2 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
    );
  };


  const editing = catalog.find((c) => c.id === editingId);

  return (
    <div className="space-y-5">
      {editing && (
        <EditComicModal
          key={editing.id}
          comic={editing}
          onClose={() => setEditingId(null)}
          onSave={(patch) => {
            onUpdateComic(editing.id, patch);
            setEditingId(null);
          }}
        />
      )}
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Comics Owned" value={String(catalog.length)} />
        <Stat label="Collection Value" value={m(stats.total)} sub="Sum of mid FMV (raw)" />
        <Stat label="India vs Intl" value={`${stats.india} / ${stats.intl}`} sub="Indian / International" />
        <Stat label="Originals vs Reprints" value={`${stats.originals} / ${stats.reprints}`} sub="Originals / Likely reprints" />
      </div>

      {/* Filter + action bar */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or UPC/ISBN…"
          className={`${selectCls} min-w-52 flex-1`}
        />
        <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectCls} aria-label="Region">
          {["All", "India", "International"].map((r) => (
            <option key={r} value={r}>{r === "All" ? "Region: All" : r}</option>
          ))}
        </select>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} className={selectCls} aria-label="Language">
          {["All", "English", "Hindi", "Bilingual"].map((l) => (
            <option key={l} value={l}>{l === "All" ? "Language: All" : l}</option>
          ))}
        </select>
        <select value={publisher} onChange={(e) => setPublisher(e.target.value)} className={selectCls} aria-label="Publisher">
          <option value="All">Publisher: All</option>
          {PUBLISHERS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        {unchecked.length > 0 && (
          <button
            onClick={runKeyCheck}
            disabled={!!keyRun}
            className="rounded-lg border border-amber-500 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
          >
            {keyRun ? `Checking ${keyRun.done}/${keyRun.total}…` : `🔑 Check key issues (${unchecked.length})`}
          </button>
        )}
        <label className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
          <input type="checkbox" className="accent-amber-500" checked={keyOnly} onChange={(e) => setKeyOnly(e.target.checked)} />
          🔑 Keys only
        </label>
        <div className="flex overflow-hidden rounded-lg border border-slate-300 text-sm font-semibold">
          {([true, false] as const).map((g) => (
            <button
              key={String(g)}
              onClick={() => setGrouped(g)}
              className={`px-3 py-2 ${grouped === g ? "bg-slate-900 text-white" : "bg-white text-slate-700 hover:bg-slate-100"}`}
            >
              {g ? "By Character" : "All"}
            </button>
          ))}
        </div>
        <button
          onClick={() => setBatching(true)}
          className="rounded-lg border border-amber-500 bg-white px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-50"
        >
          📷 Add Multiple
        </button>
        <button
          onClick={() => setAdding(true)}
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white shadow hover:bg-amber-600"
        >
          + Add Comic
        </button>
      </div>

      {/* Empty state / grid */}
      {catalog.length === 0 ? (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl">📚</div>
          <h2 className="mt-3 text-xl font-bold text-slate-900">Your catalog is empty</h2>
          <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left text-sm text-slate-600">
            <li><b>1.</b> Click <b>+ Add Comic</b>.</li>
            <li><b>2.</b> Upload a photo of your first comic cover.</li>
            <li><b>3.</b> Copy the vision prompt, send it with the photo to Claude or Gemini, and paste the JSON appraisal back here.</li>
          </ol>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              onClick={() => setAdding(true)}
              className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-amber-600"
            >
              + Add Comic
            </button>
            <button
              onClick={() => setBatching(true)}
              className="rounded-lg border border-amber-500 bg-white px-5 py-2.5 text-sm font-bold text-amber-700 hover:bg-amber-50"
            >
              📷 Add Multiple
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No comics match these filters.</p>
      ) : (
        <>
          {grouped ? (
            <div className="space-y-6">
              {groups.map((g) => (
                <details key={g.publisher} open className="rounded-2xl border border-slate-200 bg-white/60 p-3">
                  <summary className="cursor-pointer text-lg font-extrabold text-slate-900">
                    {g.publisher} <span className="text-sm font-medium text-slate-500">({g.count})</span>
                  </summary>
                  <div className="mt-3 space-y-4">
                    {g.characters.map((ch) => (
                      <details key={ch.character} open className="pl-2">
                        <summary className="cursor-pointer text-base font-bold text-amber-700">
                          {ch.character} <span className="text-xs font-medium text-slate-500">({ch.comics.length})</span>
                        </summary>
                        <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                          {ch.comics.map(renderCard)}
                        </div>
                      </details>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map(renderCard)}
            </div>
          )}
        </>
      )}

      {batching && <BatchAddDrawer catalog={catalog} onSave={onSave} onClose={() => setBatching(false)} />}

      {/* Add drawer */}
      {adding && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/50" onClick={() => setAdding(false)}>
          <aside
            className="h-full w-full max-w-md space-y-4 overflow-y-auto bg-slate-50 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Comic</h2>
              <button onClick={() => setAdding(false)} className="text-slate-500 hover:text-slate-900" aria-label="Close">✕</button>
            </div>

            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-700">1. Cover photo</h3>
              <CoverDropzone image={image} onImage={setImage} onAnalysisImage={setAnalysisImage} />
            </section>

            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-700">2. Condition</h3>
              <ConditionSelector value={condition} onChange={setCondition} />
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Personal notes (optional)"
                className={`${selectCls} mt-2 w-full`}
              />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">3. Appraisal</h3>
              <AnalyzeButton
                analysisImage={analysisImage}
                onResult={(a) => {
                  setParsed(a);
                  setJson(JSON.stringify(a, null, 2));
                }}
              />
              <details className="rounded-lg border border-slate-200 bg-white p-2" open={!!json && !parsed}>
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                  Or paste JSON from Claude / Gemini chat
                </summary>
                <div className="mt-2 space-y-2">
                  <CopyPromptButton />
                  <JsonPasteBox value={json} onValueChange={setJson} onParsed={setParsed} rows={8} />
                </div>
              </details>
              {parsed && (
                <details className="rounded-lg border border-emerald-200 bg-white p-2" open>
                  <summary className="cursor-pointer text-xs font-semibold text-emerald-700">
                    ✓ Review &amp; edit details — {parsed.title_english} {parsed.issue_number}
                  </summary>
                  <div className="mt-2">
                    <AppraisalEditor value={parsed} onChange={setParsed} />
                  </div>
                </details>
              )}
            </section>

            {saveError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{saveError}</p>}
            <button
              disabled={!parsed}
              onClick={handleSave}
              className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-white shadow enabled:hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save to My Catalog
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
