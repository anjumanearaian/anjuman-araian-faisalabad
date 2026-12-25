// GOV-03/06/09: more than one candidate photo. The family decides for each photo whether the other family may
// see it once both sides agree ("both") or not yet ("hold"). The office looks at every added photo before release,
// except in a file that needs no approval (a member's own file).
import { z } from "zod";
import { openedWithoutApproval } from "./matrimonialApproval";
export const PHOTO_URL = /^\/api\/matrimonial\/private-file\/[0-9a-f-]{36}$/i;
export const MAX_EXTRA_PHOTOS = 4;
export type GalleryPhoto = { url: string; show: "both" | "hold"; checked: boolean };
export const GallerySchema = z.array(z.object({ url: z.string().regex(PHOTO_URL), show: z.enum(["both", "hold"]) }).strict()).max(MAX_EXTRA_PHOTOS)
  .refine(v => new Set(v.map(x => x.url.toLowerCase())).size === v.length, { message: "The same photo was added twice." });
export function readGallery(profileData: any): GalleryPhoto[] {
  const rows = profileData && typeof profileData === "object" ? profileData.gallery : undefined;
  return (Array.isArray(rows) ? rows : []).filter(x => x && PHOTO_URL.test(String(x.url))).map(x => ({ url: String(x.url), show: x.show === "both" ? "both" : "hold", checked: x.checked === true }));
}
/** The office check stays with a photo; a new photo always starts unchecked. A browser can never set the check. */
export function mergeGallery(next: { url: string; show: "both" | "hold" }[], before: GalleryPhoto[]): GalleryPhoto[] {
  return next.map(x => ({ url: x.url, show: x.show, checked: before.some(b => b.url === x.url && b.checked) }));
}
/** Where the face is in each photo (percent of the picture) and how close to show it. Only for display; the photo itself is not changed. */
export const FocusSchema = z.record(z.string().regex(/^[0-9a-f-]{36}$/i), z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), z: z.number().min(1).max(3) }).strict())
  .refine(v => Object.keys(v).length <= 12, { message: "Too many photos." });
export const readFocus = (profileData: any) => { const r = FocusSchema.safeParse(profileData?.photoFocus ?? {}); return r.success ? r.data : {}; };
export const releasableGallery = (p: any): string[] => readGallery(p?.profileData).filter(x => (x.checked || openedWithoutApproval(p)) && x.show === "both").map(x => x.url);
/** Photos of `other` that `mine` may open after an accepted introduction. The pair rule is checked by the caller. */
export const releasablePhotos = (p: any): string[] => [...(p?.photoUrl ? [String(p.photoUrl)] : []), ...releasableGallery(p)];
