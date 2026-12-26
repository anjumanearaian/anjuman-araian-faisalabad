// GOV-02/14: parts of the website that the office can close for some days and open again. Shared by the server and the pages.
export type PartKey = "matrimonial" | "business" | "coupons" | "bazaar" | "services" | LogoKey;
/** Pages on which the logos of sponsor businesses can stand. */
export type LogoKey = "logos_home" | "logos_business" | "logos_interviews" | "logos_members" | "logos_updates" | "logos_matrimonial" | "logos_overseas" | "logos_about" | "logos_contact";
/** start: what counts until the office has chosen. The owner wants the new bazaar and coupons kept back until he says so. */
export const SITE_PARTS: Array<{ key: PartKey; name: string; text: string; page: string; start: boolean; /** A place for logos, not a part of its own. */ logos?: true }> = [
  { key: "matrimonial", name: "Matrimonial", text: "Rishta forms, profiles, matches and requests.", page: "/matrimonial", start: true },
  { key: "business", name: "Business directory", text: "Companies, their pages, packages and the registration form.", page: "/business", start: true },
  { key: "coupons", name: "Discount coupons", text: "Offers, the pop-up, coupon numbers and the counter of the shop. Needs the business directory.", page: "/updates?section=offers", start: false },
  { key: "bazaar", name: "Araian Bazaar", text: "Products, sellers and messages from buyers. When it is open, its button shows in the business part of the home page.", page: "/bazaar", start: false },
  { key: "services", name: "Services directory", text: "Doctors, lawyers, teachers and other services of members.", page: "/services", start: true },
  { key: "logos_home", name: "Home page", text: "", page: "/", start: true, logos: true },
  { key: "logos_business", name: "Business directory", text: "", page: "/business", start: true, logos: true },
  { key: "logos_interviews", name: "Interviews", text: "", page: "/interviews", start: true, logos: true },
  { key: "logos_members", name: "Members", text: "", page: "/members", start: false, logos: true },
  { key: "logos_updates", name: "Recent Updates", text: "", page: "/updates", start: false, logos: true },
  { key: "logos_matrimonial", name: "Matrimonial", text: "", page: "/matrimonial", start: false, logos: true },
  { key: "logos_overseas", name: "Overseas Members", text: "", page: "/overseas", start: false, logos: true },
  { key: "logos_about", name: "About Us", text: "", page: "/about", start: false, logos: true },
  { key: "logos_contact", name: "Contact Us", text: "", page: "/contact", start: false, logos: true },
];
/** The logos below the content of a page. The home page, the directory and Interviews have their own place for them. */
export function logosBelow(path: string): LogoKey | null {
  return ({ "/members": "logos_members", "/updates": "logos_updates", "/matrimonial": "logos_matrimonial", "/overseas": "logos_overseas", "/about": "logos_about", "/contact": "logos_contact" } as Record<string, LogoKey>)[path.replace(/\/+$/, "")] || null;
}
export type Parts = Record<PartKey, boolean>;
export const readParts = (saved?: any): Parts => Object.fromEntries(SITE_PARTS.map((p) => [p.key, typeof saved?.[p.key] === "boolean" ? saved[p.key] : p.start])) as Parts;
/** Coupons belong to businesses, so they close together with the directory. */
export const partOpen = (parts: Parts, key: PartKey) => parts[key] && ((key !== "coupons" && !key.startsWith("logos_")) || parts.business);
/** The part that a page belongs to; null for the pages that are always open. */
export function partOfPage(path: string): PartKey | null {
  const first = path.split(/[?#]/)[0].split("/").filter(Boolean)[0] || "";
  return ({ matrimonial: "matrimonial", rishtas: "matrimonial", rishta: "matrimonial", business: "business", offer: "coupons", coupon: "coupons", bazaar: "bazaar", item: "bazaar", services: "services" } as Record<string, PartKey>)[first] || null;
}
