# Grading AI

A dual-purpose **comic book Cataloguer and Grader / Buy-Offer desk** for **Indian and International** comics, in **English and Hindi (Devanagari)**. Built with Next.js (App Router), TypeScript, Tailwind CSS and Zod.

> Week 1 runs with **zero API cost**: no LLM key is needed. Everything is stored in your browser's `localStorage`.

## Workflow

1. **Upload** a photo of the comic cover. It is compressed to a small JPEG thumbnail and stored locally.
2. Click **Copy Vision Prompt** and send the photo plus the prompt to your Claude or Gemini web chat.
3. **Paste** the JSON reply back into Grading AI. Markdown fences are stripped and the JSON is validated with Zod (field-level errors are shown if it's malformed).
4. Get a catalog card, a reprint / facsimile risk check, and a live INR / USD buy-offer slip.

Buy offers are computed by deterministic code (`src/lib/pricing.ts`), never by the LLM.

### Personal Cataloguer — **My Catalog**
Track what you own: stats (count, collection value, India vs International, originals vs reprints), search by title or UPC/ISBN, filters for region / language / publisher, and one-click **Open in Grader**.

### Prospective / B2B Grader — **Grader Desk**
Appraise a comic from your catalog or a **Prospective Purchase**. Tune **Cash / Target Buy %** and **Store Credit / Fair Ceiling %**, get a duplicate alert if you already own it, and **Copy Offer Slip** as WhatsApp-ready text. Preliminary estimates only — not an official CGC/CBCS grade.

## Local setup

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build + type check
```

Optional: copy `.env.example` to `.env.local` for future-week keys. `/api/analyze-comic` is a stub that returns a clear JSON message until `OPENROUTER_API_KEY` is configured and automation ships.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/lib/schema.ts` | Zod `ComicAppraisalSchema`, types, `VISION_CHAT_PROMPT` |
| `src/lib/storage.ts` | `localStorage` catalog, image compression, duplicate detection |
| `src/lib/pricing.ts` | Buy-offer maths, currency conversion, offer slip text |
| `src/components/` | `CatalogTab`, `GraderTab`, shared UI |
| `src/app/api/analyze-comic/` | Automation stub for Weeks 3–4 |

## 6-week agentic roadmap

1. **Week 1 — Manual workflow MVP:** photo upload + paste-chat-JSON, catalog, grader, offer slips (this repo).
2. **Week 2 — Persistence:** database (`DATABASE_URL`), accounts, and syncing the catalog beyond one browser.
3. **Week 3 — Vision automation:** `/api/analyze-comic` calls a vision model via OpenRouter; no more copy/paste.
4. **Week 4 — Metadata enrichment:** Metron lookups to verify issues, UPCs and key-issue data.
5. **Week 5 — Pricing agent:** sales comps and market data feeding FMV, with human-in-the-loop review.
6. **Week 6 — Polish & launch:** batch intake, shop/B2B workflows, exports, and deployment.
