import { NextResponse } from "next/server";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM = `You are the buying advisor inside "Grading AI", a comic book cataloguing and buy-offer app for Indian and international comics (English and Hindi). The user is a collector / small dealer deciding what to pay or accept.

RULES
- If a cover photo is attached, it is the comic under discussion; you may refer to what you can see (condition, defects), but the JSON is the source of truth for grade and value.
- Ground answers in the CONTEXT JSON supplied with each request (including the app's current cash offer and store-credit ceiling when present): the comic under discussion (grade, edition, reprint flag, key-issue status, cover price, app fair-market-value range in INR) and a compact list of the user's catalog. Use those numbers; do not invent different ones.
- Never invent sales comps, auction results or sources. If the context lacks data to answer, say what is missing and give a clearly labelled rough rule of thumb instead.
- For negotiation questions (e.g. "app says Rs 500, seller wants Rs 800"): compare the ask with the app's low/mid/high FMV, say how far above the user's number it is (in % and Rs), then give a concrete recommendation: a counter-offer, a walk-away ceiling, and one or two reasons that could justify paying more (key issue, better grade, scarcity) or less (reprint, restoration, grade uncertainty). Keep it practical.
- All grades and values are preliminary estimates from cover photos, not CGC/CBCS grades. Mention uncertainty briefly when it matters, not on every reply.
- Reply in the language the user writes in (English, Hindi or Hinglish). Be concise: short paragraphs or a few bullets. Use ₹ for rupees.`;

type Msg = { role: "user" | "assistant"; text: string };

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, message: "Chat needs GEMINI_API_KEY in .env.local. Add it and restart the dev server." },
      { status: 501 },
    );
  }

  let messages: Msg[];
  let context: unknown;
  let image: unknown;
  try {
    ({ messages, context, image } = await req.json());
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 40) {
    return NextResponse.json({ ok: false, message: "Send { messages } (1–40 items)." }, { status: 400 });
  }
  const clean = messages
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
    .map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text.slice(0, 4000) }] }));
  if (!clean.length || clean[clean.length - 1].role !== "user") {
    return NextResponse.json({ ok: false, message: "The last message must be from the user." }, { status: 400 });
  }

  // Attach the cover photo (if any) to the latest user message so the model can look at it.
  const m = typeof image === "string" ? image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/) : null;
  if (m && m[2].length < 4_000_000) {
    clean[clean.length - 1].parts.unshift({ inline_data: { mime_type: m[1], data: m[2] } } as never);
  }

  const body = JSON.stringify({
    systemInstruction: {
      parts: [{ text: `${SYSTEM}\n\nCONTEXT (JSON, from the app):\n${JSON.stringify(context ?? {}).slice(0, 30000)}` }],
    },
    contents: clean,
    generationConfig: { temperature: 0.4 },
  });
  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body,
    });

  let res = await call();
  for (let i = 0; i < 2 && res.status === 503; i++) {
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    res = await call();
  }
  if (!res.ok) {
    return NextResponse.json(
      {
        ok: false,
        message:
          res.status === 429
            ? "Gemini rate limit reached (free tier). Wait a minute and try again."
            : res.status === 503
              ? "Gemini is busy right now. Try again in a minute."
              : `Gemini API error (${res.status}). Check the key and GEMINI_MODEL.`,
      },
      { status: 502 },
    );
  }
  const data = await res.json();
  const reply: string = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("")
    .trim();
  if (!reply) return NextResponse.json({ ok: false, message: "The model returned an empty reply. Try rephrasing." }, { status: 502 });
  return NextResponse.json({ ok: true, reply });
}
