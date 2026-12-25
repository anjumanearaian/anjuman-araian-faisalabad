// GOV-02/14: parts of the website that the office can close for some days and open again. Shared by the server and the pages.
export type PartKey = "matrimonial" | "business" | "coupons" | "bazaar" | "services";
/** start: what counts until the office has chosen. The owner wants the new bazaar and coupons kept back until he says so. */
export const SITE_PARTS: Array<{ key: PartKey; name: string; text: string; page: string; start: boolean }> = [
  { key: "matrimonial", name: "Matrimonial", text: "Rishta forms, profiles, matches and requests.", page: "/matrimonial", start: true },
  { key: "business", name: "Business directory", text: "Companies, their pages, packages and the registration form.", page: "/business", start: true },
  { key: "coupons", name: "Discount coupons", text: "Offers, the pop-up, coupon numbers and the counter of the shop. Needs the business directory.", page: "/updates?section=offers", start: false },
  { key: "bazaar", name: "Araian Bazaar", text: "Products, sellers and messages from buyers. When it is open, its button shows in the business part of the home page.", page: "/bazaar", start: false },
  { key: "services", name: "Services directory", text: "Doctors, lawyers, teachers and other services of members.", page: "/services", start: true },
];
export type Parts = Record<PartKey, boolean>;
export const readParts = (saved?: any): Parts => Object.fromEntries(SITE_PARTS.map((p) => [p.key, typeof saved?.[p.key] === "boolean" ? saved[p.key] : p.start])) as Parts;
/** Coupons belong to businesses, so they close together with the directory. */
export const partOpen = (parts: Parts, key: PartKey) => parts[key] && (key !== "coupons" || parts.business);
/** The part that a page belongs to; null for the pages that are always open. */
export function partOfPage(path: string): PartKey | null {
  const first = path.split(/[?#]/)[0].split("/").filter(Boolean)[0] || "";
  return ({ matrimonial: "matrimonial", rishtas: "matrimonial", rishta: "matrimonial", business: "business", offer: "coupons", coupon: "coupons", bazaar: "bazaar", item: "bazaar", services: "services" } as Record<string, PartKey>)[first] || null;
}
