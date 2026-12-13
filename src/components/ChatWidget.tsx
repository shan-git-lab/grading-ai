"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogComic, ComicAppraisal, ComicCondition } from "@/lib/schema";

type Msg = { role: "user" | "assistant"; text: string };

/** The cover currently on screen in the Grader Desk, reported up by GraderTab. */
export type ChatFocus = {
  appraisal: ComicAppraisal;
  condition: ComicCondition;
  imageDataUrl?: string;
  /** Deterministic offers the app currently shows, in INR. */
  cashOfferInr: number;
  creditOfferInr: number;
  cashPct: number;
  creditPct: number;
  source: "catalog" | "prospective";
};

const SUGGESTIONS = [
  "App says this is worth ₹500 but the seller wants ₹800. What should I do?",
  "Is it worth paying more because of the key-issue status?",
  "What counter-offer should I make?",
];

const label = (a: ComicAppraisal) => `${a.title_english} ${a.issue_number}`.trim();

function brief(a: ComicAppraisal, condition: string) {
  return {
    title: label(a),
    publisher: a.publisher,
    region: a.market_region,
    edition: a.edition_type,
    likely_reprint: a.is_likely_reprint,
    grade: a.grading?.estimated_grade || undefined,
    condition,
    key_issue: a.key_issue_status,
    fmv_inr: a.estimated_raw_fmv_inr,
  };
}

export default function ChatWidget({
  catalog,
  focus,
}: {
  catalog: CatalogComic[];
  /** Cover open in the Grader Desk; null when another tab is showing. */
  focus: ChatFocus | null;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pickedId, setPickedId] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const picked = focus ? undefined : catalog.find((c) => c.id === pickedId);
  const current = focus?.appraisal ?? picked?.appraisal;

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, open]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...messages, { role: "user", text: q }];
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    try {
      const context = {
        comic_under_discussion: focus
          ? {
              ...brief(focus.appraisal, focus.condition),
              app_offers_inr: {
                cash_offer: focus.cashOfferInr,
                store_credit_ceiling: focus.creditOfferInr,
                cash_pct_of_fmv_mid: focus.cashPct,
                credit_pct_of_fmv_mid: focus.creditPct,
              },
              is_in_user_catalog: focus.source === "catalog",
              full_appraisal: focus.appraisal,
            }
          : picked
            ? { ...brief(picked.appraisal, picked.condition), full_appraisal: picked.appraisal }
            : null,
        catalog_size: catalog.length,
        catalog: catalog.slice(0, 80).map((c) => brief(c.appraisal, c.condition)),
      };
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: next,
          context,
          image: focus?.imageDataUrl ?? picked?.imageDataUrl,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.message || "Chat failed.");
      setMessages([...next, { role: "assistant", text: data.reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chat failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Open chat"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-amber-600"
      >
        💬 Ask AI
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex h-[34rem] max-h-[calc(100vh-2.5rem)] w-[24rem] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl">
      <div className="flex items-center gap-2 bg-slate-900 px-4 py-2.5 text-white">
        <span className="font-bold">
          Ask <span className="text-amber-400">AI</span>
        </span>
        {messages.length > 0 && (
          <button onClick={() => setMessages([])} className="ml-auto text-xs text-slate-300 hover:text-white">
            Clear
          </button>
        )}
        <button
          onClick={() => setOpen(false)}
          aria-label="Close chat"
          className={`${messages.length ? "" : "ml-auto"} text-lg leading-none text-slate-300 hover:text-white`}
        >
          ✕
        </button>
      </div>

      <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
        {focus ? (
          <p className="text-slate-700">
            <span className="font-semibold">Discussing:</span> {label(focus.appraisal)} · {focus.appraisal.publisher}
            {focus.appraisal.grading?.estimated_grade ? ` · grade ${focus.appraisal.grading.estimated_grade}` : ""}
          </p>
        ) : (
          <label className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Discussing:</span>
            <select
              value={pickedId}
              onChange={(e) => setPickedId(e.target.value)}
              className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1.5 py-1 text-slate-900"
            >
              <option value="">General question (no comic)</option>
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {label(c.appraisal)} — {c.appraisal.publisher}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="space-y-2 text-sm text-slate-600">
            <p>
              {current
                ? "I can see this comic's grade, edition, value and your offer. Ask me about the deal."
                : "Open a comic in the Grader Desk, or pick one above, and I'll use its details."}
            </p>
            <div className="flex flex-col items-start gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                m.role === "user" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-900"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-slate-500">Thinking…</p>}
        {error && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2 border-t border-slate-200 p-2.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this comic or deal…"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-lg bg-amber-500 px-3.5 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
