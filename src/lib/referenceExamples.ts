import { promises as fs } from "fs";
import path from "path";

const ROOT = path.join(process.cwd(), "reference");
const MAX_EXAMPLES = 5;
const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export type ReferencePart =
  | { inline_data: { mime_type: string; data: string } }
  | { text: string };

/**
 * Few-shot parts built from reference/examples.json: for each verified comic, its cover image
 * followed by the correct answer. Missing/invalid entries are skipped so a bad file never breaks analysis.
 */
export async function loadReferenceParts(): Promise<ReferencePart[]> {
  let entries: { image?: string; verified?: unknown; notes?: string }[];
  try {
    entries = JSON.parse(await fs.readFile(path.join(ROOT, "examples.json"), "utf8")).examples ?? [];
  } catch {
    return [];
  }
  const parts: ReferencePart[] = [];
  for (const e of entries.slice(0, MAX_EXAMPLES)) {
    if (!e?.image || !e.verified) continue;
    const file = path.resolve(ROOT, e.image);
    const mime = MIME[path.extname(file).toLowerCase()];
    if (!mime || !file.startsWith(ROOT + path.sep)) continue;
    try {
      const data = (await fs.readFile(file)).toString("base64");
      parts.push(
        { text: "REFERENCE EXAMPLE (verified correct answer for the next image):" },
        { inline_data: { mime_type: mime, data } },
        { text: JSON.stringify(e.verified) + (e.notes ? `\nNote: ${e.notes}` : "") },
      );
    } catch {
      continue;
    }
  }
  if (parts.length) {
    parts.push({ text: "END OF REFERENCE EXAMPLES. Now analyse the NEW image below. Do not copy details from the examples." });
  }
  return parts;
}
