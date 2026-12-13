import { ComicAppraisalSchema, type CatalogComic, type ComicAppraisal } from "./schema";
import { PRICE_CHECK_VERSION, applyPriceEraCheck } from "./priceCheck";

export const CATALOG_KEY = "grading_ai_catalog_v1";

/**
 * Load the catalog, filling defaults for fields added later and running the one-time
 * price-vs-era reprint check on comics that haven't had it. `changed` means the result
 * differs from what is stored and should be persisted; `notes` lists comics re-labelled.
 */
export function loadCatalogMigrated(): { catalog: CatalogComic[]; changed: boolean; notes: string[] } {
  if (typeof window === "undefined") return { catalog: [], changed: false, notes: [] };
  try {
    const raw = window.localStorage.getItem(CATALOG_KEY);
    if (!raw) return { catalog: [], changed: false, notes: [] };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { catalog: [], changed: false, notes: [] };
    let changed = false;
    const notes: string[] = [];
    const catalog = (parsed as CatalogComic[]).map((c) => {
      const r = ComicAppraisalSchema.safeParse(c.appraisal);
      if (!r.success) return c;
      // Older saves stored a boolean `price_checked` (= rules version 1).
      const old = c.appraisal as Partial<ComicAppraisal> & { price_checked?: boolean };
      const prev = old.price_check_version ?? (old.price_checked ? 1 : 0);
      r.data.price_check_version = prev;
      if (prev < PRICE_CHECK_VERSION) {
        changed = true;
        const note = applyPriceEraCheck(r.data);
        if (note) notes.push(note);
      }
      return { ...c, appraisal: r.data };
    });
    return { catalog, changed, notes };
  } catch {
    return { catalog: [], changed: false, notes: [] };
  }
}

export function getCatalog(): CatalogComic[] {
  return loadCatalogMigrated().catalog;
}

function writeCatalog(catalog: CatalogComic[]): void {
  window.localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
}

/** Persists catalog; throws a friendly Error if storage quota is exceeded. */
export function persistCatalog(catalog: CatalogComic[]): void {
  try {
    writeCatalog(catalog);
  } catch {
    throw new Error(
      "Browser storage is full. Delete a few comics from your catalog and try again.",
    );
  }
}

export function saveComicToCatalog(comic: CatalogComic): CatalogComic[] {
  const next = [comic, ...getCatalog().filter((c) => c.id !== comic.id)];
  persistCatalog(next);
  return next;
}

export function deleteComicFromCatalog(id: string): CatalogComic[] {
  const next = getCatalog().filter((c) => c.id !== id);
  persistCatalog(next);
  return next;
}

export function updateComicInCatalog(
  id: string,
  patch: Partial<Omit<CatalogComic, "id">>,
): CatalogComic[] {
  const next = getCatalog().map((c) => (c.id === id ? { ...c, ...patch } : c));
  persistCatalog(next);
  return next;
}

export function newComicId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Resize a phone photo to a compact JPEG data URL for localStorage. */
export function compressCoverImage(
  file: File,
  maxWidth = 420,
  quality = 0.75,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please choose an image file."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas is not supported in this browser."));
        return;
      }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image."));
    };
    img.src = url;
  });
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const normIssue = (s: string) => norm(s).replace(/^(no|issue|vol)\s+/, "").replace(/^#\s*/, "");

export function findDuplicateInCatalog(
  catalog: CatalogComic[],
  titleEnglish: string,
  issueNumber: string,
  publisher: ComicAppraisal["publisher"] | string,
): CatalogComic | undefined {
  const t = norm(titleEnglish);
  const i = normIssue(issueNumber);
  return catalog.find(
    (c) =>
      norm(c.appraisal.title_english) === t &&
      normIssue(c.appraisal.issue_number) === i &&
      c.appraisal.publisher === publisher,
  );
}

/** Crop one comic out of a group photo. `box` is [ymin, xmin, ymax, xmax] on a 0–1000 scale. */
export function cropImage(
  dataUrl: string,
  box: [number, number, number, number],
  maxWidth = 420,
  quality = 0.75,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const pad = 0.01; // small margin so edges aren't clipped
      const [y0, x0, y1, x1] = box.map((v) => v / 1000);
      const sx = Math.max(0, x0 - pad) * img.width;
      const sy = Math.max(0, y0 - pad) * img.height;
      const sw = Math.min(1, x1 + pad) * img.width - sx;
      const sh = Math.min(1, y1 + pad) * img.height - sy;
      if (sw < 10 || sh < 10) return reject(new Error("Crop too small."));
      const scale = Math.min(1, maxWidth / sw);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas is not supported in this browser."));
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error("Could not read image."));
    img.src = dataUrl;
  });
}

export const cropToThumbnail = (dataUrl: string, box: [number, number, number, number]) =>
  cropImage(dataUrl, box);
