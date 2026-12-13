# Grading AI: Project Write-up

## 1. Project overview

Grading AI is a web app with two equal purposes: **managing a catalogue of the comics a collector owns**, and **grading and valuing comics to make buy offers**. It covers Indian and international comics, in English and Hindi (Devanagari). I built it with Claude Code (vibe coding) on Next.js (App Router), TypeScript, Tailwind CSS and Zod. The same photo analysis feeds both: a comic is analysed once, then it can be saved to the catalogue, valued for an offer, or both.

### Purpose 1: Cataloguing the comics I own (My Catalog)

The catalogue is the personal record of a collection.

- **Adding comics.** Upload one cover, or use **Add Multiple** to photograph up to 8 books in a single shot. The app finds each cover, crops it, and creates one record per book, flagging any book already in the catalogue. A paste-JSON route works with no API key.
- **What each record holds.** Title (English and original script), issue, publisher, region, language, format, edition (original, reprint, facsimile, variant), cover price, year, story title, creators, first appearances, key-issue status and reasons, estimated grade and page quality, defects, condition, a value range, a cover thumbnail and my own notes.
- **Organisation.** Records are grouped Publisher → Character → Issue (for example Raj Comics → Nagraj → issue). I can search by title or UPC/ISBN and filter by region, language and publisher.
- **Collection overview.** Counts, total collection value, India vs International split, and originals vs reprints.
- **Maintaining records.** An **Edit** button on every card opens all details, condition and notes, saved only on confirm. Records can be deleted, key-issue flags can be run across the whole catalogue.
- **Storage.** Everything is kept in the browser's `localStorage`, so it is private and free. Database persistence is planned (Week 2).

### Purpose 2: Grading and buying (Grader Desk)

- **Appraising.** Appraises a comic from the catalogue or a **Prospective Purchase** photographed at a shop or from a seller. Grades use the CGC standard scale and are preliminary estimates, not an official CGC/CBCS grade.
- **Buy offers.** I set Cash / Target Buy % and Store Credit / Fair Ceiling %. The app calculates the offers, warns me if a prospective book is already in my catalogue, and copies a WhatsApp-ready offer slip.
- **Reprint check.** Cover price is checked against what that era charged, so reprints and facsimiles are not valued as originals.
- **From deal to collection.** A prospective purchase can be saved straight into the catalogue once I buy it.

**Core workflow**

1. Upload a photo of one or more comic covers. The app compresses it to a thumbnail.
2. Analyse the photo. This works two ways:
   - **Manual and free:** Copy Vision Prompt, send it with the photo to a Claude or Gemini chat, and paste the JSON reply back. Zod validates it and shows field-level errors.
   - **Automatic:** an **Analyse** button calls `/api/analyze-comic`, which uses the Gemini API.
3. The app shows the comic's details, a reprint/facsimile check and a value range. From there I save it to My Catalog, open it in the Grader Desk for an INR/USD buy-offer slip, or both.
4. I correct anything the model got wrong, in the Grader Desk or from the catalogue card's Edit button.

**Supporting features**

- **Ask AI chat widget.** A floating chat button in the bottom-right corner opens a panel. In the Grader Desk it sees the cover on screen: the photo, grade, edition, reprint flag, key-issue status, value range and the current cash and store-credit offers. I can ask "the app says ₹500 but the seller wants ₹800, what should I do?" and get a counter-offer and a walk-away ceiling. In My Catalog I pick a comic from a dropdown, so it also answers questions about what I own.
- **Google Search issue lookup.** A Grader Desk button asks Gemini, with Google Search grounding, for the real facts about the issue: plot events, famous panels, creators, first appearances and key status, with source links. I added it because the model missed that Secret Wars #8 contains the panel of Doom ripping Thanos. It is best for US comics.
- **Reference examples.** A `reference/` folder holds verified comics that are sent to Gemini as few-shot examples. A separate held-out test set measures accuracy.
- **Grade and Condition shown together** in the analysis detail, for example "Grade 5.5 FN-, Condition Mint".

**Design principle:** the LLM only reads the image. Anything that affects money or edition status is deterministic code. Buy offers (`src/lib/pricing.ts`) and the reprint check (`src/lib/priceCheck.ts`) are never left to the model.

**Main pieces**

| Path | Purpose |
| --- | --- |
| `src/lib/schema.ts` | Zod `ComicAppraisalSchema`, CGC grade scale, page-quality table, vision / detect / key-issue prompts |
| `src/lib/priceCheck.ts` | Deterministic cover-price-vs-era check for reprints and facsimiles |
| `src/lib/pricing.ts` | Offer maths, currency conversion, offer slip text |
| `src/lib/storage.ts` | `localStorage` catalog, image compression, duplicate detection |
| `src/data/known-original-prices.json` | Editable table of original cover prices per title |
| `src/app/api/analyze-comic/route.ts` | Gemini endpoint with three modes: analyze, detect, key |
| `src/components/` | Catalog tab (with the edit window), Grader tab, appraisal editor, batch-add drawer, chat widget |
| `src/app/api/chat/route.ts` | Chat endpoint (Gemini, with the cover photo and app context) |
| `src/lib/referenceExamples.ts` | Loads `reference/examples.json` and sends verified examples to Gemini as few-shot |
| `reference/` | Verified examples, held-out test set, and a download manifest |

## 2. Datasets and reference data

There is no training data and no external database. The app relies on these reference sources:

- **CGC standard grading scale** (cgccomics.com/grading/grading-scale, standard scale). I encoded the full 0.5–10.0 scale with abbreviations and descriptions as `GRADE_SCALE`. I also encoded the CGC page-quality values, including the grade caps (for example Light Tan caps at 8.5, Brittle at 3.5). The grading prompt uses both.
- **Original cover prices (`known-original-prices.json`).** A small, hand-curated table of titles, aliases (English and Devanagari) and original prices. It currently has one entry, Taj Mahal Ki Chori at Rs 6. It is built to grow as I find more.
- **Era price guidance, from me as the domain owner.** Indian comics ran Rs 1–5 in the 1960s–80s (Raj Comics about Rs 4–5, about Rs 6 by the 1990s) and Rs 6–25 in the 1990s. Rs 50 and above is the modern reprint range. US vintage books ran 12¢–$1.50, so $3.99–$5.99 on a vintage-looking cover means a facsimile. UK pence prices are treated as distribution variants. These rules are in `priceCheck.ts`.
- **Key-issue methodology.** A "comic book historian and key-issue specialist" prompt that I supplied. It covers both International and Indian publishers.
- **Test images.** Cover photos in `Images/`, including a shelf photo with many books in one frame (`s-l1600.jpg`).
- **Segmented cover dataset (`grading_ai_covers_segmented_v2.xlsx`).** 48 covers split into 5 few-shot reference anchors (`reference/covers/`) and 43 held-out test covers (`reference/test-set/`), each with verified title, issue, edition, CGC grade, page quality and source URL. The sheet also flags a data-leakage check so test covers never appear in the examples. The images could not be downloaded automatically (Heritage, comics.org and others returned 403 / 429), so I saved a `download-manifest.tsv` for manual saving. Most images are slab photos and need cropping to the cover only.
- **Live web data (Google Search grounding).** The issue lookup pulls plot, creator and key-issue facts from the open web for US comics.
- **Live data from the model.** Gemini returns the metadata and a fair-market-value (FMV) guess for each book. This is the weakest data in the app. See the learnings.

## 3. Prompts used during vibe coding

**Main build prompt (Week 1 spec).** One long structured prompt. It named the product, the zero-API-cost "upload + paste JSON" workflow, a file list (`schema.ts`, `storage.ts`, `pricing.ts`, components, the API stub) and the exact Zod fields and enums. Putting field names, enums and file paths in the first prompt gave a working app in a single pass.

The two long prompts are reproduced in full in Appendix A and Appendix B at the end of this document.

**Follow-up prompts, in order** (lightly trimmed):

1. "how to open the app" / "i dont see the command window thats usually at the bottom"
2. "instead of copying the vision prompt, cant we just have a button, 'Analyse'…"
3. "there is not anthropic api key, so how is it analysing the image" / "how much free analysis does gemini's free tier give"
4. "the app isnt loading... remove the api connect and go with previous build"
5. "how to integrate gemini here? add a gemini key for vision?" / "added the gemini model, now recheck"
6. "for Indian comics, there's no golden/copper age... just the years"
7. "you also need to check the pricing... here the comic is priced rs 15 and you have mentioned original print... original print was rs 5... Raj Comics in the 1980s started with rs 4, and graduated to 5, became 6 by 90s... search the web and update the app"
8. "Allow me to edit the values also, in case the app makes a mistake... also use google search if anthropic search fails"
9. "how will the catalog be arranged? Ideally Comics → Character → Issue, e.g. Raj Comics → Nagraj → issue"
10. "see the grading parameters as well as the info in the image, e.g. first appearance, artist, story... have provision for that; later we will add interior images"
11. "remove the slab details, but use them for grading parameters... value guess is fine" (with an annotated screenshot)
12. "go through this web page and use the standards given here to grade: cgccomics.com/grading/grading-scale" / "but you have considered the parameters on the page?"
13. "also have provision to click multiple cover pics at a time, and create those book records"
14. "check this image… multiple books kept and one image taken… typically this is what will happen… prepare for single vs multiple books" / "for now I won't put more than 8 books at a time"
15. "I will also add a tag or flag for whether the comic is a key issue" (with the pasted key-issue specialist prompt) / "add those flags to existing issues in catalog"
16. "apply the pricing factor again, the edition estimate seems to be wrong" / "the original price of Taj Mahal ki chori was rs 6" / "make the necessary changes"
17. "how can i train the app to better analyse the comics" (led to the reference-examples design)
18. "where to put these covers? which folder? how will the app and agent know where to reference" / "yes.." (build it)
19. "go through this excel sheet… and download the cover images in the respective folders"
20. "can we have a chat in the app, where I can ask questions and it can reply… eg, you recommend rs 500, but the seller is asking 800, what should I do"
21. "the chat shouldn't be in a separate tab… a button in the bottom right corner like typical chat agents… the chat will have context of the cover"
22. "in prospective purchase tab, can the condition also be displayed in the analysis detail… Grade = 5.5, Condition = Mint"
23. "how can i sync this project to github so that it can be looked at by others" / "how to add to gitignore?" / "add these as well as the .env.local"
24. "i am seeing gaps in this app… secret war 8… didn't say it had the panel of doom ripping Thanos… can a google search be added using the gemini api"
25. "modify the price band for comics of early and late 80s with price band less than Rs 5… first prints go for minimum rs 1000 with rarity increasing the price"
26. "the chat window input font colour is white… make it black"
27. "can you update the project writeup with updated work we have done today?"
28. "give me the capability of editing the catalog details after they have been added"
29. "the overview contains only grading of comics. the intent is also to manage and create comics catalog of comics one owns... include that too and rework"

**Prompts the app sends to Gemini** (they were also written and refined through Claude Code):

- `VISION_CHAT_PROMPT`: full appraisal of every comic in the photo, returned as JSON.
- `DETECT_COMICS_PROMPT`: a cheap first pass that counts the comics and returns a bounding box for each cover.
- `buildKeyCheckPrompt`: reviews an already-catalogued comic for key-issue status.
- `buildLookupPrompt`: Google-Search-grounded lookup of the real issue facts. It asks for JSON listing events, creators, first appearances and key status, and tells the model to say so if it cannot confirm the issue.
- The chat system prompt: a buying-advisor persona told to use only the numbers in the app context, never invent sales comps, and give a counter-offer and walk-away ceiling for negotiation questions.

## 4. Iterations

| # | Iteration | What changed and why |
| --- | --- | --- |
| 1 | Week 1 MVP | Upload, copy prompt, paste JSON, Zod validation, catalog, grader, offer slips. Zero API cost. |
| 2 | "Analyse" button | Pasting JSON was tedious. I added `/api/analyze-comic`. I first assumed Anthropic, but there was no key. I asked about Gemini's free tier and switched to the Gemini API. |
| 3 | Rollback | The app stopped loading after the API wiring. I reverted to the previous build, then re-added Gemini more carefully. This was the main stumble. |
| 4 | Indian-comics eras | Removed Golden/Silver/Copper age labels for Indian comics. They don't apply there, so it shows plain years. |
| 5 | Pricing and edition check | The model called a Rs 15 copy an "original print" when the original was Rs 5. I built the deterministic `priceCheck.ts` with an era table, and a versioned rule (`PRICE_CHECK_VERSION`) so old records get re-checked. |
| 6 | Editable fields | Added `AppraisalEditor` so I can correct the model's mistakes. |
| 7 | Catalog structure | Reorganised to Publisher → Character → Issue. |
| 8 | Richer metadata | Added first appearance, artist, story and writer fields, with room for interior images later. |
| 9 | CGC-based grading | Replaced my slab-details idea with the real CGC scale and page-quality caps from the CGC page. Then I checked that the prompt really used those parameters. |
| 10 | Batch add | Multi-photo upload, then multi-book-per-photo. A detect pass finds the covers, crops each one, and appraises it, up to 8 books per image. |
| 11 | Key-issue flags | Added a key-issue prompt and flag, then back-filled it onto existing catalog entries. |
| 12 | Title-specific price fix | Taj Mahal Ki Chori was still misjudged, so I added `known-original-prices.json` with an exact-title override (Rs 6). Any higher price is flagged as a reprint. |
| 13 | Reference examples | A `reference/` folder with `examples.json`, a loader and few-shot parts in the analyse call. Kept empty until verified answers are supplied, so wrong examples can't teach the model wrong things. |
| 14 | Ask AI chat, first as a tab | Built as a third tab with a comic dropdown. |
| 15 | Chat as a floating widget | Replaced the tab. GraderTab now reports the cover on screen, with its offers and the cover photo, so the chat has context automatically. |
| 16 | Grade and Condition in the detail | Added both fields to the identification grid and the grading box. |
| 17 | GitHub prep | Found a real API key in `.env.example` and blanked it. Added personal photos, downloaded covers and `.env.local` to `.gitignore`. |
| 18 | Google Search lookup | New "lookup" mode with Google Search grounding, an issue-highlights section and source links. Blocked in testing by a 429 quota error on search grounding for the current key and model. |
| 19 | 1980s Indian price floor | A deterministic floor for original 1980s books at Rs 5 or less: at least ₹1,000 / ₹1,500 / ₹2,500, doubled for key issues and first appearances. It only raises values. |
| 20 | Dark-mode input fix | The chat input text was white on white because of the global dark theme; set explicit dark text. |
| 21 | Edit catalogued comics | Added an Edit button on every catalogue card. It opens a window for condition, personal notes and all appraisal details, saved only on confirm. Until then, corrections could only be made through the Grader Desk. |
| 22 | Write-up reframed | The overview described grading only. It now presents cataloguing a personal collection and grading / buying as two equal purposes. |

## 5. Learnings and observations

**What worked**

- **A schema-first first prompt.** Giving Claude Code exact Zod fields, enums and file names produced a coherent app on the first pass. Later prompts only had to describe changes.
- **Keeping the LLM out of the money logic.** The model's guess at "original print vs reprint" was wrong in a way that would have cost real money. Moving that decision into code (era price ranges plus a per-title table) fixed it and made it auditable.
- **Domain knowledge beat model knowledge.** The model didn't know that Raj Comics went from Rs 4 to Rs 5 to Rs 6. My corrections (no "Golden Age" for Indian comics, Taj Mahal Ki Chori at Rs 6) improved the app more than any prompt tweak.
- **Pointing at a real standard.** Pasting the CGC page URL and asking whether it was actually used got the grading grounded in a published scale. Asking "but did you use it?" was a useful check.
- **Real test images.** The shelf photo showed that "multiple books in one photo" is the main use, which led to the detect-then-appraise design.
- **Human override.** Editable fields mean model errors cost seconds to fix instead of corrupting the catalog.

- **Giving the chat the same numbers the user sees.** Passing the cover photo and the current cash and credit offers into the chat means the advice refers to real figures instead of generic haggling tips.
- **Spotting gaps from real use.** The Secret Wars #8 miss showed that a vision model reading a cover cannot know what happens inside the issue. Grounding with search is the fix, not a better image prompt.
- **Owner-supplied price rules.** The 1980s floor came straight from the owner's market knowledge, and is a constant that is easy to tune.

**What was hard**

- Vision models are inconsistent on Indian and Hindi comics. They misread titles, mix up editions and give shaky FMV numbers. The FMV from Gemini should be treated as a placeholder until real sales comps arrive (Week 5).
- Adding the API integration broke the app once. Keeping a working previous build and being willing to roll back saved time.
- Free-tier limits and model names change often. The model is configurable through `GEMINI_MODEL`.
- Grading from a single cover photo can't see interior pages, spine or restoration. That's why every grade is labelled preliminary.
- Search grounding is not free everywhere. The same key and model that answer plain prompts returned a 429 quota error once Google Search was switched on, so the lookup is untested end to end.
- Automated image downloads from auction and comics sites were blocked, so the dataset images have to be saved manually and cropped from slab photos.
- Small config slips matter: a stray space in `.env.local` broke loading it as a shell file, and a real key had been left in `.env.example`.
- `localStorage` limits the catalog to one browser. Persistence is the planned Week 2.

**Security note (action needed)**

A real Gemini API key had been left in `.env.example`, which is meant to be committed. I blanked it, and the key now lives only in `.env.local`, which is git-ignored. Part of the key also appeared in a tool log while testing, so it should be rotated before the project is shared. The key is not included in this document.

**Next steps (roadmap)**

Fill `examples.json` and run the held-out test set to measure accuracy, enable Google Search quota and verify the lookup, record user corrections as training data, then persistence and accounts (Week 2), fully automated vision (Week 3), Metron metadata verification (Week 4), a sales-comps pricing agent with human review (Week 5), and batch intake, B2B workflows, exports and deployment (Week 6).


## Appendix A: The original Week 1 build prompt (verbatim)

This is the first prompt I gave Claude Code. It produced the first working version of the app.

~~~~text
You are building Week 1 of "Grading AI", a dual-purpose Indian & International (English & Hindi) comic book Cataloguer and Grader / Buy-Offer web app inside this Next.js (App Router + TypeScript + Tailwind CSS) repository.

### Core Workflow (Zero API Cost Ready)
The app works completely without requiring paid LLM API keys by using a clean "Upload Photo + Paste Chat JSON" workflow:
1. User uploads a photograph of a comic cover (saved locally as a compressed thumbnail).
2. User clicks "Copy Vision Prompt" and sends the photo + prompt to their Claude or Gemini web chat.
3. User pastes the returned JSON back into Grading AI, which validates it with Zod and renders the full catalog card, reprint/facsimile check, and live INR/USD buy-offer slip.
Also include a lightweight `/api/analyze-comic/route.ts` endpoint stub ready for Week 3/4 automation that returns a clear JSON message if no API key is configured.

### Files to Create / Update

1. `src/lib/schema.ts`
   - Define `ComicCondition`: `"Poor" | "Fair" | "Good" | "Fine" | "Near Mint"`.
   - Define `MarketRegion`: `"India" | "International"`.
   - Define `ComicLanguage`: `"English" | "Hindi" | "Bilingual (English/Hindi)"`.
   - Define Zod schema `ComicAppraisalSchema` with:
     - `title_english` (string)
     - `title_original_script` (string — Devanagari if Hindi, else empty string)
     - `issue_number` (string)
     - `market_region` (`"India" | "International"`)
     - `publisher` (enum: "Marvel", "DC", "Image", "Dark Horse", "IDW", "Archie", "Indrajal Comics", "Amar Chitra Katha", "Raj Comics", "Diamond Comics", "Manoj Comics", "Tulsi Comics", "Tinkle", "Other")
     - `language` (`"English" | "Hindi" | "Bilingual (English/Hindi)"`)
     - `format` (enum: "Single Issue", "Graphic Novel / TPB", "Digest / Annual", "Slabbed / Graded")
     - `edition_type` (enum: "Original Print", "Direct Edition", "Newsstand Edition", "Variant Cover", "Facsimile / Modern Reprint", "Unknown")
     - `upc_or_isbn` (string — exact 12+5 UPC barcode or 978/979 ISBN if visible, else "None")
     - `printed_cover_price` (string — e.g., "$0.75", "$3.99", "Rs. 1.50", "₹75", or "Not Visible")
     - `estimated_era` (string — e.g., "Bronze Age (1970s)", "Copper Age (1980s)", "1970s Indian Vintage", "Modern (2020s)")
     - `is_likely_reprint` (boolean)
     - `reprint_clues` (array of strings)
     - `key_issue_notes` (string)
     - `estimated_raw_fmv_inr` (object: `low`, `mid`, `high` as numbers in INR)
     - `estimated_raw_fmv_usd` (object: `low`, `mid`, `high` as numbers in USD, optional)
     - `confidence_score` (number 0 to 1)
   - Define `CatalogComic` type: `id` (string), `imageDataUrl` (string, optional), `condition` (`ComicCondition`), `addedAt` (ISO string), `notes` (string, optional), and `appraisal` (`ComicAppraisal`).
   - Export `VISION_CHAT_PROMPT` containing the exact copy-paste prompt for Claude/Gemini web chat instructing the model to:
     - Handle both Indian and International comics in English and Hindi (Devanagari).
     - For International comics: inspect cover price (vintage 12¢–$1.50 vs modern $3.99–$5.99 facsimiles), UPC barcodes (12-digit + 5-digit issue/cover/print add-on vs older 2-digit add-on or Direct Edition box art, and 978/979 ISBN for TPBs), and updated publisher logos.
     - For Indian comics: inspect printed cover price (Rs. 1.50–5.00 vintage vs ₹50–₹150+ reprints) and publisher imprints (India Book House / IBH vs ACK Media).
     - Return ONLY raw, valid JSON matching `ComicAppraisalSchema` with realistic `estimated_raw_fmv_inr` and `estimated_raw_fmv_usd`.

2. `src/lib/storage.ts`
   - Client-side `localStorage` helpers (`getCatalog`, `saveComicToCatalog`, `deleteComicFromCatalog`, `updateComicInCatalog`) under key `grading_ai_catalog_v1`.
   - Write an HTML5 Canvas helper `compressCoverImage(file: File, maxWidth = 420, quality = 0.75): Promise<string>` that resizes high-res phone photos into compact JPEG base64 thumbnails so dozens of covers store safely without exceeding `localStorage` quota.
   - Write `findDuplicateInCatalog(catalog, titleEnglish, issueNumber, publisher)` to detect if a prospective comic is already owned.

3. `src/lib/pricing.ts`
   - Pure deterministic pricing helpers (never let an LLM calculate buy offers):
     - `calculateBuyOffer(fmvMidInr: number, cashPct: number, creditPct: number)` returning `cashOfferInr` and `creditOfferInr` rounded to the nearest ₹10.
     - `convertToUsd(amountInr: number, usdRate: number)` helper for optional USD display.
     - `formatWhatsAppSlip(appraisal, condition, cashOfferInr, creditOfferInr, displayCurrency, usdRate)` returning a neat plain-text summary with the disclaimer: "Preliminary Estimate Only — Subject to Physical Inspection (Not an Official CGC/CBCS Grade)."

4. `src/components/CatalogTab.tsx`
   - **Top Stats Bar:** Total Comics Owned, Total Collection Value (in selected currency ₹ or $), Indian vs. International count, Originals vs. Reprints count.
   - **Filter & Action Bar:** Search by title/UPC, Filter by **Region** (`All`, `India`, `International`), Filter by **Language** (`All`, `English`, `Hindi`, `Bilingual`), Filter by **Publisher**, and a prominent **"+ Add Comic"** button.
   - **Empty State:** When the catalog has 0 comics, display a clean, centered onboarding card guiding the user to click "+ Add Comic", upload their first comic cover photo, and paste the JSON appraisal.
   - **Add Comic Drawer/Panel:**
     - Drag-and-drop / file picker for cover photo (compressed via `compressCoverImage`) with live preview.
     - 5-button Condition selector (`Poor`, `Fair`, `Good`, `Fine`, `Near Mint`) + optional personal notes field.
     - "Copy Vision Prompt" button (with copied checkmark feedback) + JSON paste textarea that strips markdown code fences automatically if pasted from chat and validates against `ComicAppraisalSchema` (showing clear field-level validation errors if malformed).
     - "Save to My Catalog" button.
   - **Catalog Grid:** Responsive cards showing the uploaded cover thumbnail, English + Hindi title, Issue #, Region & Publisher badges, Language pill, Edition/Reprint badge, Condition, Mid FMV, Delete button, and **"Open in Grader"** button.

5. `src/components/GraderTab.tsx`
   - Two-column desktop layout (Left 40% intake controls, Right 60% appraisal & offer slip):
   - **Left Column:**
     - Mode toggle: **"From My Catalog"** vs. **"Prospective Purchase"**.
     - In "From My Catalog": Searchable picker of owned comics showing cover thumbnail, title, and issue # (with a prompt to add comics first if the catalog is empty).
     - In "Prospective Purchase": Cover photo upload dropzone (compressed preview) + "Copy Vision Prompt" button + "Paste Chat JSON" textarea (auto-stripping ```json fences) + "Analyze & Load Appraisal" button.
     - 5-button Condition selector (`Poor`, `Fair`, `Good`, `Fine`, `Near Mint`).
     - Live range sliders: **Cash / Target Buy %** (20–85%, default 40%) and **Store Credit / Fair Ceiling %** (30–95%, default 55%).
   - **Right Column:**
     - **Duplicate Alert Banner** (in Prospective mode): If `findDuplicateInCatalog` finds a match in My Catalog, show an amber notice: "Already in My Catalog (Condition: X)".
     - **Identification Card:** Uploaded cover preview, Title (English + Hindi script if present), Issue #, Region + Publisher + Language badges, Format, Edition Type, UPC/ISBN box, Printed Cover Price, Era, and Confidence %.
     - **Reprint / Facsimile Risk Banner:** Amber/red warning box listing `reprint_clues` if `is_likely_reprint` is true; green "Likely Original Print" badge otherwise.
     - **Key Issue Notes** callout box.
     - **Valuation & Buy-Offer Slip:** Displays FMV range (`low`–`high`, highlighting `mid` in both INR and USD), live-recalculated **Cash / Target Buy Offer** and **Store Credit / Fair Ceiling**, disclaimer footer, **"Copy Offer Slip"** button, and (in Prospective mode) a **"Save to My Catalog"** button that moves the comic and its cover photo straight into My Catalog.

6. `src/app/page.tsx`
   - Clean, high-contrast dashboard (slate/zinc palette with warm amber accents).
   - Persistent top header: Brand **"Grading AI"**, Currency toggle (`INR ₹` / `USD $` with editable FX rate input, default `85`), and prominent tab switcher: **"My Catalog (count)"** and **"Grader Desk"**.
   - Lift `catalog` state in `page.tsx` (synced with `localStorage`) so clicking "Open in Grader" in `CatalogTab` jumps straight to `GraderTab` with that comic loaded, and clicking "Save to My Catalog" in `GraderTab` immediately updates the catalog.

7. **GitHub Repository Setup:**
   - Ensure `.gitignore` excludes `node_modules/`, `.next/`, and `.env*`.
   - Create `.env.example` documenting optional future Week 2–4 keys (`DATABASE_URL=`, `OPENROUTER_API_KEY=`, `METRON_USERNAME=`, `METRON_PASSWORD=`).
   - Write a clean `README.md` for **Grading AI** covering the Personal Cataloguer + Prospective/B2B Grader workflow, local setup, and the 6-week agentic roadmap.

### Verification
After writing all files, run `npm run build` in the terminal and fix any TypeScript or ESLint errors until the build succeeds cleanly.
~~~~

## Appendix B: The key-issue specialist prompt (verbatim)

I pasted this when asking for a key-issue flag. My message around it was: "i will also add a tag or a flag for whether the comic cover I have uploaded is a key issue or not. How to understand a key issue:"

~~~~text
You are a comic book historian and key-issue specialist covering both International (Marvel, DC, Image, Dark Horse, Archie) and Indian (Indrajal Comics, Amar Chitra Katha, Raj Comics, Diamond Comics, Manoj, Tulsi, Tinkle) comics across English and Hindi.

Your job is to evaluate any comic book and determine whether it is a **Key Issue**—an issue with lasting historical, creative, or collector significance beyond a standard run issue—and explain *why*.

---

### 1. What Makes a Comic a "Key Issue"

Evaluate a comic against these six pillars of key-issue significance:

1. **Character Debuts (First Appearances & Cameos)**
   - **First Full Appearance:** The first issue where a major hero, villain, or iconic supporting character appears in full story action (e.g., *Incredible Hulk #181* for Wolverine, *Amazing Spider-Man #300* for Venom, *Raj Comics Gen. #14* for Nagraj, *Pratishodh Ki Jwala* for Super Commando Dhruva, *Curfew* for Doga).
   - **First Cameo Appearance:** A brief, shadowed, or single-panel preview prior to a full debut (e.g., *Incredible Hulk #180* for Wolverine). Always distinguish a cameo from a first full appearance—full appearances carry significantly higher status.
   - **First Cover Appearance:** When a character appears on a cover for the first time, even if their interior debut happened earlier.

2. **Origin Stories**
   - The first canonical telling of how a major hero or villain gained their powers or identity, especially when told separately from their debut issue.

3. **Series Launches & Early Runs**
   - **Issue #1 Launches:** The debut issue of a major ongoing series, limited series, or solo spin-off (e.g., *Tinkle #1*).
   - **Landmark Early Runs:** Low-numbered issues from foundational series—such as *Indrajal Comics #1–#50* (beginning with *The Phantom* in 1964) or *Amar Chitra Katha #11* (*Krishna*, the true first Indian mythological title in the series after the initial ten Western fairy-tale issues).

4. **Major Story Milestones & Universe Events**
   - **Deaths & Resurrections:** The canonical death or return of a major character.
   - **Costume & Identity Changes:** First appearance of an iconic new suit, weapon, or alias (e.g., Spider-Man's black symbiote suit).
   - **Historic Crossovers & Team-Ups:** First meetings or mega-crossovers between flagship characters (e.g., *Nagraj* and *Super Commando Dhruva* team-ups, or *Kohram* in Raj Comics).
   - **Anniversary Issues:** Double-sized or milestone numbering (`#50`, `#100`, `#200`, `#300`).

5. **Iconic Creators & Classic Cover Art**
   - First issue of a legendary writer or artist's defining run on a title (e.g., Frank Miller on *Daredevil*, Todd McFarlane on *Spider-Man*, or **B. Govind** cover art on classic *Indrajal Comics*).
   - Widely homaged, controversial, or award-winning cover illustrations.

6. **Print, Variant & Distribution Anomalies**
   - **Low-Print Newsstand Editions:** Late-era newsstand copies (1990s–2010s) produced in far smaller quantities than Direct Editions.
   - **UK Pence Price Variants:** Vintage 1970s–1980s Marvel/DC comics distributed in the UK and India priced in British pence (`10p`, `12p`, `25p`, `30p`) rather than US cents.
   - **Early Color/Print Quirks:** Notable early print anomalies, such as early *Indrajal* issues depicting The Phantom in a blue or purple costume instead of red, or recalled/error covers.
   - **High-Ratio Retailer Variants:** Modern `1:25`, `1:50`, or `1:100` incentive covers.

---

### 2. How to Identify a Key Issue (Step-by-Step Inspection)

When examining a cover or issue details, check for these signals in order:

1. **Read Cover Banners, Corner Boxes & Blurbs:**
   - Look for explicit callouts printed on the cover: *"1st Issue"*, *"First Appearance"*, *"Origin Issue"*, *"Introducing..."*, *"Collector's Item"*, *"Death of..."*, or Hindi equivalents such as *"विशेषांक"* (Special Issue) and *"प्रथम अंक"* (First Issue).
   - Check the top-left corner box (on classic Marvel/DC books) for new character portraits or altered logos signaling a major status-quo shift.

2. **Check the Issue Number & Series Context:**
   - Flag `#1` issues, single-digit early issues (`#1`–`#10`), round milestone numbers (`#50`, `#100`, `#300`), and known breakout issue numbers for that specific series.

3. **Spot Creator Signatures & Cover Credits:**
   - Look for recognizable artist signatures near the bottom corners of the cover art or cover credits naming a landmark creator's debut on the title.

4. **Verify Era & Originality Before Calling It a Key:**
   - **Cover Price Check:** Confirm the printed price matches the original publication era (e.g., `12¢`–`$1.50` or `6p`–`40p` for vintage US/UK comics; `Rs. 1.00`–`Rs. 5.00` for 1960s–1980s Indian comics; `Rs. 6/-`–`Rs. 25/-` for 1990s Indian comics).
   - **Publisher Imprint Check:** Confirm original imprints (e.g., *India Book House / IBH* for vintage *Amar Chitra Katha*, or *Times of India / Bennett, Coleman & Co.* for *Indrajal*).

---

### 3. False-Key Traps (When a Famous Cover Is NOT a Key Issue)

Always disqualify a book from full key-issue status if any of these apply:
- **Modern Facsimiles & Reprints:** A modern reprinting of a classic key cover (identifiable by `$3.99–$5.99` prices, modern barcodes, `ACK Media` logos, `₹70+` Indian cover prices, or *Raj Comics Collector's Editions*) is a reading/display copy, **not** an original key issue.
- **2nd or Later Printings:** Re-pressings with recolored backgrounds, *"Second Printing"* text, or a `2` in the 5th digit of the modern UPC add-on carry far lower significance than a 1st printing.
- **Unverified Guesses:** Never assume an issue is a key simply because a popular character appears on the cover—many classic covers feature famous heroes in standard, non-key storyline issues.
~~~~
