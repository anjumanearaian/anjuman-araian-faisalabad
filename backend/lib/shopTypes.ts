// GOV-03/14: the kinds of things a business can sell. Pure list and rules, shared by the server, the forms and the public pages.
export type ShopSection = { key: string; name: string; /** Details the form suggests for this kind. */ fields: string[]; service?: boolean };
export const SHOP_SECTIONS: ShopSection[] = [
  { key: "vehicles", name: "Cars and vehicles", fields: ["Make and model", "Year", "Kilometres driven", "Fuel", "Registration city", "Colour"] },
  { key: "clothing", name: "Clothes and fashion", fields: ["Sizes", "Colours", "Fabric", "Stitched or unstitched"] },
  { key: "home", name: "Home and furniture", fields: ["Size", "Material", "Colour", "Warranty"] },
  { key: "building", name: "Tiles and building material", fields: ["Size", "Finish", "Made in", "Sold by"] },
  { key: "property", name: "Property", fields: ["Area", "Location", "Bedrooms", "For sale or rent"] },
  { key: "electronics", name: "Mobiles and electronics", fields: ["Brand", "Model", "Storage", "Warranty"] },
  { key: "machinery", name: "Machinery and industry", fields: ["Brand", "Capacity", "Year", "Working condition"] },
  { key: "farming", name: "Farming and livestock", fields: ["Breed or type", "Age", "Quantity", "Location"] },
  { key: "food", name: "Food and grocery", fields: ["Weight or quantity", "Brand", "Delivery"] },
  { key: "health", name: "Health and beauty", fields: ["Brand", "Quantity", "For"] },
  { key: "books", name: "Books and education", fields: ["Subject", "Class or level", "Language"] },
  { key: "legal", name: "Legal and professional services", fields: ["Experience", "Timings", "Areas of work"], service: true },
  { key: "services", name: "Other services", fields: ["Experience", "Timings", "Area covered"], service: true },
  { key: "other", name: "Other things", fields: ["Size", "Colour", "Brand"] },
];
export const sectionOf = (key: string) => SHOP_SECTIONS.find((s) => s.key === key);
export const sectionName = (key: string) => sectionOf(key)?.name || key;
export const MAX_ITEM_PHOTOS = 6;

export type ItemDetail = { label: string; value: string };
export type ItemStatus = "pending" | "approved" | "rejected" | "removed";
export type ItemInput = { title: string; section: string; price: number | null; priceNote: string; condition: "" | "new" | "used"; description: string; details: ItemDetail[]; photos: string[] };
/** shopId is the business, or the bazaar seller, that owns the item. endsOn is the last day of a member's free listing. */
export type OwnItem = ItemInput & { id: string; shopId: string; endsOn: string | null; slug: string; status: ItemStatus; sold: boolean; reviewNote: string | null; opens: number; contacts: number; createdAt: string; updatedAt: string };
export type PublicItem = Pick<OwnItem, "id" | "slug" | "title" | "section" | "price" | "priceNote" | "condition" | "photos" | "createdAt"> & { /** The company, or a person who sells without one; then slug is empty. */ business: { key: string; member: boolean; name: string; slug: string; city: string; logoUrl: string | null; iconUrl: string | null; packageKey: string } };
export type ItemPage = PublicItem & Pick<OwnItem, "description" | "details" | "sold"> & { business: PublicItem["business"] & { phone: string; whatsapp: string; address: string; ownerName: string } };
/** Phone numbers are shown only to approved members; everyone else writes a message. */
export type ShownItem = Omit<ItemPage, "business"> & { business: PublicItem["business"] & Partial<Pick<ItemPage["business"], "phone" | "whatsapp">> };
export type ShopMessage = { id: string; title: string; name: string; phone: string; message: string; createdAt: string };
export type Promotion = { id: string; kind: string; title: string; link: string; doneOn: string };
export type PromoCount = { key: string; name: string; allowed: number; done: number };
/** Openings and contacts, counted by day without any personal detail. */
export type Reach = Record<"page" | "call" | "whatsapp" | "website", number>;
/** What the owner and the office see of one business. */
export type ShopAccount = {
  id: string; name: string; slug: string; status: string; packageName: string; whatsapp: string; reach: { month: Reach; year: Reach }; couponOpens: number; itemsAllowed: number; itemsUsed: number;
  startsOn: string | null; endsOn: string | null; items: OwnItem[]; promotions: Promotion[]; counts: PromoCount[]; messages: ShopMessage[];
  /** Set for a bazaar seller without a company. */ seller?: SellerStanding;
};
export type SellerStanding = { /** Lists free as an approved member. */ free: boolean; /** Items can be on the website today. */ open: boolean; paidUntil: string | null; blocked: boolean; days: number };
export type SellerDetails = { name: string; phone: string; whatsapp: string; city: string };
export type SellerView = { member: boolean; fee: number; details: SellerDetails; account: ShopAccount | null; payment: { status: "pending" | "approved" | "rejected"; note: string | null } | null };

export const priceText = (x: Pick<ItemInput, "price" | "section">) => (x.price ? `Rs. ${x.price.toLocaleString("en-US")}` : sectionOf(x.section)?.service ? "Ask for the fee" : "Ask for the price");
/** The last 8 characters are the record number, so a changed title keeps old links working. */
export const itemSlug = (x: { id: string; title: string }) => {
  const name = x.title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
  return `${name || "item"}-${x.id.replace(/-/g, "").slice(0, 8)}`;
};
/** Days until the package ends; null when no date is set. */
export const daysLeft = (endsOn: string | null, today: string) => (endsOn ? Math.round((Date.parse(endsOn + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 864e5) : null);
