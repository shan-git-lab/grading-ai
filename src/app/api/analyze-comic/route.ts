import { NextResponse } from "next/server";
import {
  ComicAppraisalSchema,
  DETECT_COMICS_PROMPT,
  buildKeyCheckPrompt,
  buildLookupPrompt,
  parseLookupJson,
  parseKeyCheckJson,
  VISION_CHAT_PROMPT,
  parseBoxesJson,
  parseComicsJson,
} from "@/lib/schema";
import { loadReferenceParts } from "@/lib/referenceExamples";

// Override with GEMINI_MODEL in .env.local if Google renames/retires this one.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/**
 * POST { image: dataUrl, mode?: "analyze" | "detect" }
 *  - analyze (default): full appraisal of every comic in the photo.
 *  - detect: cheap pass that only counts the comics and returns their cover boxes.
 *  - key: review an already-catalogued comic ({ appraisal, image? }) for key-issue status.
 */
export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        message:
          "Automated analysis is not configured. Set GEMINI_API_KEY in .env.local and restart, or use the Copy Vision Prompt + Paste Chat JSON workflow.",
      },
      { status: 501 },
    );
  }

  let image: unknown;
  let mode: unknown;
  let rawAppraisal: unknown;
  try {
    ({ image, mode, appraisal: rawAppraisal } = await req.json());
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const lookup = mode === "lookup";
  const keyCheck = mode === "key";
  const m =
    typeof image === "string" ? image.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/) : null;
  if (!m && !keyCheck && !lookup) {
    return NextResponse.json({ ok: false, message: "Send { image } as a base64 data URL." }, { status: 400 });
  }
  const detect = mode === "detect";
  let keyAppraisal;
  if (keyCheck || lookup) {
    const ap = ComicAppraisalSchema.safeParse(rawAppraisal);
    if (!ap.success) {
      return NextResponse.json({ ok: false, message: "Send a valid { appraisal }." }, { status: 400 });
    }
    keyAppraisal = ap.data;
  }

  if (lookup) {
    // Google Search grounding can't be combined with a JSON response mime type, so ask for JSON in text.
    const searchCall = () =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildLookupPrompt(keyAppraisal!) }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.1 },
        }),
      });
    let r = await searchCall();
    for (let i = 0; i < 2 && r.status === 503; i++) {
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
      r = await searchCall();
    }
    if (!r.ok) {
      return NextResponse.json(
        {
          ok: false,
          message:
            r.status === 429
              ? "Gemini rate limit reached (search grounding has a smaller free quota). Wait and try again."
              : `Google Search lookup failed (${r.status}). Check that this model supports search grounding.`,
          detail: (await r.text()).slice(0, 400),
        },
        { status: 502 },
      );
    }
    const d = await r.json();
    const cand = d.candidates?.[0];
    const txt: string = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
    const seen = new Set<string>();
    const sources: { title: string; url: string }[] = [];
    for (const c of cand?.groundingMetadata?.groundingChunks ?? []) {
      const url: string | undefined = c?.web?.uri;
      if (url && !seen.has(url) && sources.length < 6) {
        seen.add(url);
        sources.push({ title: c.web.title || url, url });
      }
    }
    const merged = parseLookupJson(txt, keyAppraisal!, sources);
    if (!merged.ok) {
      return NextResponse.json({ ok: false, message: "Could not read the search results.", errors: merged.errors }, { status: 502 });
    }
    return NextResponse.json({ ok: true, appraisal: merged.data });
  }

  // Few-shot ground truth from reference/ — full analysis only (detect/key stay cheap).
  const referenceParts = !detect && !keyCheck ? await loadReferenceParts() : [];

  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              ...referenceParts,
              ...(m ? [{ inline_data: { mime_type: m[1], data: m[2] } }] : []),
              {
                text: keyCheck
                  ? buildKeyCheckPrompt(keyAppraisal!)
                  : detect
                    ? DETECT_COMICS_PROMPT
                    : VISION_CHAT_PROMPT,
              },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });

  const textOf = async (r: Response): Promise<string> => {
    const d = await r.clone().json();
    return (d.candidates?.[0]?.content?.parts ?? [])
      .map((p: { text?: string }) => p.text ?? "")
      .join("");
  };
  const emptyDetect = async (r: Response) => {
    if (!detect || !r.ok) return false;
    const b = parseBoxesJson(await textOf(r));
    return !b.ok || b.boxes.length === 0;
  };

  // Gemini returns 503 during demand spikes (retry with back-off). In detect mode it
  // also occasionally answers with an empty list, so retry that case too.
  let res = await call();
  for (let i = 0; i < 3; i++) {
    const busy = res.status === 503;
    if (!busy && !(await emptyDetect(res))) break;
    await new Promise((r) => setTimeout(r, busy ? 1500 * (i + 1) : 300));
    res = await call();
  }

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json(
      {
        ok: false,
        message:
          res.status === 429
            ? "Gemini rate limit reached (free tier). Wait a minute and try again."
            : res.status === 503
              ? "Gemini is busy right now. Try again in a minute."
              : `Gemini API error (${res.status}). Check the key and GEMINI_MODEL.`,
        detail: detail.slice(0, 500),
      },
      { status: 502 },
    );
  }

  const data = await res.json();
  const text: string = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");

  if (keyCheck) {
    const merged = parseKeyCheckJson(text, keyAppraisal!);
    if (!merged.ok) {
      return NextResponse.json({ ok: false, message: "Could not read the key-issue review.", errors: merged.errors }, { status: 502 });
    }
    return NextResponse.json({ ok: true, appraisal: merged.data });
  }

  if (detect) {
    const boxes = parseBoxesJson(text);
    if (!boxes.ok) {
      return NextResponse.json({ ok: false, message: "Could not locate comics in the photo.", errors: boxes.errors }, { status: 502 });
    }
    return NextResponse.json({ ok: true, boxes: boxes.boxes });
  }

  const parsed = parseComicsJson(text);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, message: "The model's reply didn't match the appraisal schema.", errors: parsed.errors },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true, comics: parsed.comics, skipped: parsed.skipped });
}

export async function GET() {
  return NextResponse.json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY) });
}
