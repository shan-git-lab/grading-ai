"use client";

import { useEffect, useState } from "react";
import CatalogTab from "@/components/CatalogTab";
import ChatWidget, { type ChatFocus } from "@/components/ChatWidget";
import GraderTab, { type GraderMode } from "@/components/GraderTab";
import {
  deleteComicFromCatalog,
  loadCatalogMigrated,
  persistCatalog,
  newComicId,
  saveComicToCatalog,
  updateComicInCatalog,
} from "@/lib/storage";
import type {
  CatalogComic,
  ComicAppraisal,
  ComicCondition,
  DisplayCurrency,
} from "@/lib/schema";

type Tab = "catalog" | "grader";

export default function Home() {
  const [catalog, setCatalog] = useState<CatalogComic[]>([]);
  const [tab, setTab] = useState<Tab>("catalog");
  const [currency, setCurrency] = useState<DisplayCurrency>("INR");
  const [usdRate, setUsdRate] = useState(85);
  const [graderMode, setGraderMode] = useState<GraderMode>("catalog");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chatFocus, setChatFocus] = useState<ChatFocus | null>(null);
  const [notice, setNotice] = useState<string[]>([]);

  // Load from localStorage after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    const { catalog: loaded, changed, notes } = loadCatalogMigrated();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCatalog(loaded);
    if (changed) {
      try {
        persistCatalog(loaded);
      } catch {
        /* storage full — the check will simply run again next load */
      }
    }
    if (notes.length) setNotice(notes);
  }, []);

  function handleSave(c: {
    imageDataUrl?: string;
    condition: ComicCondition;
    notes?: string;
    appraisal: ComicAppraisal;
  }): string | null {
    try {
      const next = saveComicToCatalog({
        id: newComicId(),
        addedAt: new Date().toISOString(),
        ...c,
      });
      setCatalog(next);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Could not save.";
    }
  }

  function handleDelete(id: string) {
    try {
      setCatalog(deleteComicFromCatalog(id));
      if (selectedId === id) setSelectedId(null);
    } catch {
      /* ignore */
    }
  }

  function handleUpdateAppraisal(id: string, appraisal: ComicAppraisal) {
    try {
      setCatalog(updateComicInCatalog(id, { appraisal }));
    } catch {
      /* storage full — keep the in-memory catalog unchanged */
    }
  }

  function handleUpdateComic(id: string, patch: { condition: ComicCondition; notes: string; appraisal: ComicAppraisal }) {
    try {
      setCatalog(updateComicInCatalog(id, patch));
    } catch {
      alert("Could not save the changes — browser storage may be full.");
    }
  }

  function openInGrader(id: string) {
    setSelectedId(id);
    setGraderMode("catalog");
    setTab("grader");
  }

  const tabBtn = (active: boolean) =>
    `rounded-lg px-4 py-2 text-sm font-bold transition ${
      active ? "bg-amber-500 text-white shadow" : "text-slate-300 hover:bg-slate-700"
    }`;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <h1 className="text-xl font-extrabold tracking-tight">
            Grading <span className="text-amber-400">AI</span>
          </h1>
          <nav className="flex gap-1">
            <button className={tabBtn(tab === "catalog")} onClick={() => setTab("catalog")}>
              My Catalog ({catalog.length})
            </button>
            <button className={tabBtn(tab === "grader")} onClick={() => setTab("grader")}>
              Grader Desk
            </button>
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <div className="flex overflow-hidden rounded-lg border border-slate-600">
              {(["INR", "USD"] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1.5 font-semibold ${
                    currency === c ? "bg-amber-500 text-white" : "text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {c === "INR" ? "INR ₹" : "USD $"}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1 text-slate-300">
              ₹/$
              <input
                type="number"
                min={1}
                step="0.5"
                value={usdRate}
                onChange={(e) => setUsdRate(Number(e.target.value) || 0)}
                className="w-20 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-white focus:border-amber-500 focus:outline-none"
                aria-label="USD to INR exchange rate"
              />
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {notice.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <div className="flex items-start justify-between gap-3">
              <p className="font-bold">
                Price check re-labelled {notice.length} comic(s) as likely reprints (the printed price doesn&apos;t match the era):
              </p>
              <button onClick={() => setNotice([])} className="text-amber-700 hover:text-amber-900" aria-label="Dismiss">✕</button>
            </div>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {notice.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
            <p className="mt-1 text-xs">Their values were reset to a reprint level (about 1–3× the cover price). Open a comic in the Grader to edit anything that looks wrong.</p>
          </div>
        )}
        <div hidden={tab !== "catalog"}>
          <CatalogTab
            catalog={catalog}
            currency={currency}
            usdRate={usdRate}
            onSave={handleSave}
            onDelete={handleDelete}
            onOpenInGrader={openInGrader}
            onUpdateAppraisal={handleUpdateAppraisal}
            onUpdateComic={handleUpdateComic}
          />
        </div>
        <div hidden={tab !== "grader"}>
          <GraderTab
            catalog={catalog}
            currency={currency}
            usdRate={usdRate}
            mode={graderMode}
            onModeChange={setGraderMode}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onSave={handleSave}
            onUpdateAppraisal={handleUpdateAppraisal}
            onFocusChange={setChatFocus}
          />
        </div>
      </main>
      <ChatWidget catalog={catalog} focus={tab === "grader" ? chatFocus : null} />
    </div>
  );
}
