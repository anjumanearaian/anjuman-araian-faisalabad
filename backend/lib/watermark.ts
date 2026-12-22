// GOV-03/09: every identity document, payment proof and rishta photo that is viewed or downloaded
// carries an "anjumanearaian.org" stamp, so a copy taken from the dashboard cannot be passed off or
// reused elsewhere. The original upload stays unchanged in storage; the stamp is added when served.
// PDFs are served as stored (they are already shown only to the authorised office).
import { BADGE_PNG, DOCUMENT_TILE_PNG, PHOTO_TILE_PNG } from "../assets/watermarkAssets";

export type StampKind = "document" | "photo";
const STAMPABLE = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Which stored categories are stamped, and how strongly. Public content photos and member card photos are not. */
export function stampKindFor(storedCategory: string): StampKind | null {
  const [c] = String(storedCategory || "").split(":");
  if (c === "matrimonial-photo") return "photo";
  if (c === "matrimonial-cnic" || c === "matrimonial-payment-proof" || c === "member-cnicFrontUrl" || c === "member-cnicBackUrl"
    || c === "member-additional-document" || c === "member-paymentProofUrl" || c === "business-payment-proof" || c.startsWith("finance-")) return "document";
  return null;
}

// A static require so the deployment bundler includes the native image library with the function.
let sharpModule: any;
const loadSharp = async () => {
  if (sharpModule === undefined) { try { const m = require("sharp"); sharpModule = m.default ?? m; } catch { sharpModule = null; } }
  return sharpModule;
};

export async function stampImage(data: Buffer, mimeType: string, kind: StampKind): Promise<{ data: Buffer; mimeType: string; stamped: boolean }> {
  if (!STAMPABLE.has(mimeType)) return { data, mimeType, stamped: false };
  const sharp = await loadSharp();
  if (!sharp) return { data, mimeType, stamped: false };
  try {
    const img = sharp(data, { failOn: "none" }).rotate(); // respect phone orientation
    const meta = await img.metadata();
    const w = meta.autoOrient?.width || meta.width || 0, h = meta.autoOrient?.height || meta.height || 0;
    if (!w || !h) return { data, mimeType, stamped: false };
    // One stamp sheet scaled over the whole picture (no tile seams, words always complete).
    const tile = await sharp(Buffer.from(kind === "document" ? DOCUMENT_TILE_PNG : PHOTO_TILE_PNG, "base64")).resize({ width: w, height: h, fit: "cover" }).png().toBuffer();
    const badgeW = Math.min(w - 8, Math.max(160, Math.round(w * 0.55)));
    const badge = await sharp(Buffer.from(BADGE_PNG, "base64")).resize({ width: badgeW }).png().toBuffer();
    const badgeMeta = await sharp(badge).metadata();
    const out = await img
      .composite([
        { input: tile, left: 0, top: 0, blend: "over" },
        { input: badge, left: Math.max(0, w - badgeW - 4), top: Math.max(0, h - (badgeMeta.height || 30) - 4) },
      ])
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    return { data: out, mimeType: "image/jpeg", stamped: true };
  } catch (error) {
    console.error("watermark failed", (error as Error)?.message);
    return { data, mimeType, stamped: false };
  }
}
