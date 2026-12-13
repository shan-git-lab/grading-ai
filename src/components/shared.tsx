"use client";

import { useRef, useState } from "react";
import {
  CONDITIONS,
  VISION_CHAT_PROMPT,
  parseAppraisalJson,
  type ComicAppraisal,
  type Box,
  type DetectedComic,
  type ComicCondition,
} from "@/lib/schema";
import { compressCoverImage } from "@/lib/storage";

export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "amber" | "green" | "red" | "blue" | "violet";
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    amber: "bg-amber-100 text-amber-800 ring-amber-200",
    green: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    red: "bg-red-100 text-red-800 ring-red-200",
    blue: "bg-sky-100 text-sky-800 ring-sky-200",
    violet: "bg-violet-100 text-violet-800 ring-violet-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function ConditionSelector({
  value,
  onChange,
}: {
  value: ComicCondition;
  onChange: (c: ComicCondition) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Condition">
      {CONDITIONS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => onChange(c)}
          className={`rounded-lg border px-1 py-2 text-xs font-semibold transition ${
            value === c
              ? "border-amber-500 bg-amber-500 text-white shadow"
              : "border-slate-300 bg-white text-slate-700 hover:border-amber-400"
          }`}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

export function CoverDropzone({
  image,
  onImage,
  onAnalysisImage,
}: {
  image?: string;
  onImage: (dataUrl: string | undefined) => void;
  /** Higher-res copy (not stored) used for AI analysis so barcodes/prices stay legible. */
  onAnalysisImage?: (dataUrl: string | undefined) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle(file?: File) {
    if (!file) return;
    setError(null);
    try {
      const [thumb, big] = await Promise.all([
        compressCoverImage(file),
        compressCoverImage(file, 2048, 0.85),
      ]);
      onImage(thumb);
      onAnalysisImage?.(big);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not process image.");
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handle(e.dataTransfer.files?.[0]);
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed p-4 transition ${
          drag ? "border-amber-500 bg-amber-50" : "border-slate-300 bg-white hover:border-amber-400"
        }`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="Cover preview" className="h-28 w-20 rounded object-cover shadow" />
        ) : (
          <div className="flex h-28 w-20 items-center justify-center rounded bg-slate-100 text-2xl text-slate-400">
            📷
          </div>
        )}
        <div className="text-sm text-slate-600">
          <p className="font-semibold text-slate-800">
            {image ? "Replace cover photo" : "Drop cover photo here"}
          </p>
          <p>or click to choose a file</p>
          <p className="mt-1 text-xs text-slate-400">Saved locally as a compressed thumbnail.</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handle(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Send a photo to /api/analyze-comic. Returns every comic found (1 for a single cover). */
export async function analyzeImage(analysisImage: string): Promise<DetectedComic[]> {
  const res = await fetch("/api/analyze-comic", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: analysisImage }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    const extra = Array.isArray(data.errors) ? ` (${data.errors.slice(0, 3).join("; ")})` : "";
    throw new Error((data.message ?? "Analysis failed.") + extra);
  }
  return data.comics as DetectedComic[];
}

/** Cheap pass: how many comics are in this photo and where (boxes on a 0–1000 scale). */
export async function detectComics(image: string): Promise<Box[]> {
  const res = await fetch("/api/analyze-comic", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image, mode: "detect" }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.message ?? "Could not detect comics.");
  return data.boxes as Box[];
}

/** Review a catalogued comic for key-issue status; returns the appraisal with key fields filled in. */
export async function checkKeyIssue(appraisal: ComicAppraisal, image?: string): Promise<ComicAppraisal> {
  const res = await fetch("/api/analyze-comic", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode: "key", appraisal, image }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.message ?? "Key-issue check failed.");
  return data.appraisal as ComicAppraisal;
}

/** Look the issue up with Gemini + Google Search (real plot events, creators, key status, sources). */
export async function lookupIssue(appraisal: ComicAppraisal): Promise<ComicAppraisal> {
  const res = await fetch("/api/analyze-comic", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode: "lookup", appraisal }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.message ?? "Issue lookup failed.");
  return data.appraisal as ComicAppraisal;
}

export function AnalyzeButton({
  analysisImage,
  onResult,
}: {
  analysisImage?: string;
  onResult: (a: ComicAppraisal) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!analysisImage) return;
    setLoading(true);
    setError(null);
    try {
      const found = await analyzeImage(analysisImage);
      if (found.length > 1) {
        throw new Error(
          `This photo shows ${found.length} comics. Use “📷 Add Multiple” in My Catalog to catalogue them all at once.`,
        );
      }
      onResult(found[0].appraisal);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={!analysisImage || loading}
        className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-white shadow enabled:hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {loading ? "Analysing…" : "✨ Analyse"}
      </button>
      {!analysisImage && <p className="mt-1 text-xs text-slate-500">Upload a cover photo first.</p>}
      {error && <p className="mt-1 rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function CopyPromptButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(VISION_CHAT_PROMPT);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:border-amber-400"
    >
      {copied ? "✓ Copied!" : "📋 Copy Vision Prompt"}
    </button>
  );
}

/** Textarea that live-validates pasted chat JSON. Reports parsed appraisal (or null) upward. */
export function JsonPasteBox({
  value,
  onValueChange,
  onParsed,
  rows = 6,
}: {
  value: string;
  onValueChange: (v: string) => void;
  onParsed?: (a: ComicAppraisal | null) => void;
  rows?: number;
}) {
  const result = value.trim() ? parseAppraisalJson(value) : null;
  return (
    <div>
      <textarea
        value={value}
        rows={rows}
        onChange={(e) => {
          const v = e.target.value;
          onValueChange(v);
          const r = v.trim() ? parseAppraisalJson(v) : null;
          onParsed?.(r && r.ok ? r.data : null);
        }}
        placeholder="Paste the JSON your Claude / Gemini chat returned (``` fences are stripped automatically)…"
        className="w-full rounded-lg border border-slate-300 bg-white p-2 font-mono text-xs text-slate-800 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
      />
      {result && !result.ok && (
        <ul className="mt-1 max-h-32 list-disc overflow-auto rounded-lg bg-red-50 p-2 pl-6 text-xs text-red-700">
          {result.errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {result?.ok && (
        <p className="mt-1 text-xs font-medium text-emerald-700">
          ✓ Valid appraisal: {result.data.title_english} {result.data.issue_number}
        </p>
      )}
    </div>
  );
}
