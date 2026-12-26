// GOV-02/03/04: the one description of a membership category and its fee. Pure rules, no database, used by the
// server and by the admin and public pages, so Settings, Finance, forms and receipts cannot show different fees.
import { canonicalMembershipType, membershipLabel, registerMembershipLabels } from "./membershipCategory";

export type FeeFrequency = "year" | "once" | "months";
export type FeeCurrency = "PKR" | "USD";
export type MembershipFee = {
  id: string; type: string; name: string; description: string;
  amount: number | null; currency: FeeCurrency; frequency: FeeFrequency; months: number | null;
  eligibility: string; onForm: boolean; active: boolean;
  /** Finance income head used on receipts. Worked out from the category, never typed twice. */
  incomeHead: string;
  /** Fee as people read it, worked out from the fields above. */
  fee: string;
};

const HEADS: Record<string, string> = {
  ordinary: "Annual Membership Fee", life: "Life Membership Fee", patron: "Patron Membership Fee",
  overseas: "Overseas Membership Fee", overseas_life: "Overseas Life Membership Fee",
};
export const BASE_TYPES = ["ordinary", "life", "overseas", "overseas_life"] as const;
export const isBaseType = (type: string) => (BASE_TYPES as readonly string[]).includes(type);

export function incomeHeadFor(type: string, name: string): string {
  return HEADS[type] || `${name.trim().replace(/\s+member(ship)?$/i, "")} Membership Fee`;
}
export function feeText(t: Pick<MembershipFee, "amount" | "currency" | "frequency" | "months">): string {
  if (!t.amount) return "To be set";
  const money = t.currency === "USD" ? `$${t.amount.toLocaleString("en-US")}` : `Rs. ${t.amount.toLocaleString("en-US")}`;
  return t.frequency === "once" ? `${money} once` : t.frequency === "months" ? `${money} / ${t.months} months` : `${money} / year`;
}
/** Months a paid membership lasts; null means for life. */
export function termMonths(t: Pick<MembershipFee, "frequency" | "months"> | undefined | null): number | null {
  return !t || t.frequency === "once" ? null : t.frequency === "months" ? t.months || null : 12;
}

const DEFAULTS: Array<Partial<MembershipFee> & { type: string; name: string }> = [
  { id: "t1", type: "ordinary", name: "Annual Member", amount: 1000, currency: "PKR", frequency: "year", description: "Voting rights, welfare access and member directory" },
  { id: "t2", type: "life", name: "Life Member", amount: 3000, currency: "PKR", frequency: "once", description: "Permanent membership with all regular-member benefits" },
  { id: "t4", type: "overseas", name: "Overseas Annual Member", amount: 100, currency: "USD", frequency: "year", description: "International chapter access" },
  { id: "t5", type: "overseas_life", name: "Overseas Lifetime Member", amount: null, currency: "USD", frequency: "once", description: "Permanent membership for Anjuman members living abroad" },
];
const finish = (t: Omit<MembershipFee, "incomeHead" | "fee">): MembershipFee => ({ ...t, incomeHead: incomeHeadFor(t.type, t.name), fee: feeText(t) });

/**
 * Reads the saved list. Older saved rows hold the fee as free text and no "amount". For those, Annual and Lifetime
 * keep the Rs 1,000 / Rs 3,000 that the live site has always charged, whatever was typed in the old box, so this
 * release does not change any fee by itself. A new fee starts only with an approved schedule.
 */
export function readMembershipFees(saved: unknown): MembershipFee[] {
  const rows = Array.isArray(saved) ? saved.filter((x) => x && typeof x === "object") as any[] : [];
  const out: MembershipFee[] = [];
  for (const row of rows) {
    const type = canonicalMembershipType(row.type);
    if (!type || type === "patron" || out.some((x) => x.type === type)) continue;
    const base = DEFAULTS.find((x) => x.type === type);
    const structured = "amount" in row && ["year", "once", "months"].includes(row.frequency);
    const typed = Number(String(row.fee || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0] || 0) || null;
    const name = String(row.name || base?.name || membershipLabel(type)).trim();
    out.push(finish({
      id: String(row.id || type), type, name: /^(regular \/ )?annual member$|^ordinary member$/i.test(name) ? "Annual Member" : name,
      description: String(row.description || ""), eligibility: String(row.eligibility || ""),
      amount: structured ? (Number(row.amount) > 0 ? Number(row.amount) : null) : ["ordinary", "life"].includes(type) ? base!.amount! : typed,
      currency: structured ? (row.currency === "USD" ? "USD" : "PKR") : base?.currency || "PKR",
      frequency: structured ? row.frequency : base?.frequency || "year", months: row.frequency === "months" ? Number(row.months) || null : null,
      onForm: row.onForm !== false, active: row.active !== false,
    }));
  }
  for (const d of DEFAULTS) if (!out.some((x) => x.type === d.type)) {
    // A base category that is missing from an old saved list stays available to the office only (as before).
    const missingFromSaved = rows.length > 0 && d.type !== "overseas_life";
    out.push(finish({ id: d.id!, type: d.type, name: d.name, description: d.description || "", eligibility: "", amount: d.amount ?? null, currency: d.currency!, frequency: d.frequency!, months: null, onForm: !missingFromSaved, active: true }));
  }
  registerMembershipLabels(out);
  return out;
}
/** Categories an applicant can choose: active, open for applications and with a fee set. */
export const applicantFees = (list: MembershipFee[]) => list.filter((t) => t.active && t.onForm && Boolean(t.amount));
export const findFee = (list: MembershipFee[], type: unknown) => { const code = canonicalMembershipType(type); return code ? list.find((t) => t.type === code) : undefined; };

/** Permanent code of a new category. "overseas_c_" marks fees taken in US dollars, "c_" fees in rupees. */
export function newCategoryCode(name: string, currency: FeeCurrency, used: string[]): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_member(ship)?$/, "").slice(0, 32) || "category";
  const base = (currency === "USD" ? "overseas_c_" : "c_") + slug;
  let code = base;
  for (let n = 2; used.includes(code); n++) code = `${base}_${n}`;
  return code;
}

export type MembershipFeeInput = Pick<MembershipFee, "type" | "name" | "description" | "eligibility" | "amount" | "currency" | "frequency" | "months" | "onForm" | "active">;
/** Checks a proposed list against the current one. Returns the finished list or one plain message. */
export function planMembershipFees(current: MembershipFee[], input: MembershipFeeInput[]): { ok: true; tiers: MembershipFee[] } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const tiers: MembershipFee[] = [], used = current.map((t) => t.type);
  for (const row of input) {
    const old = row.type ? current.find((t) => t.type === row.type) : undefined;
    if (row.type && !old) return fail("A category changed. Refresh the page and try again.");
    const name = row.name.trim();
    if (name.length < 3) return fail("Every category needs a name.");
    if (row.amount !== null && (!Number.isFinite(row.amount) || row.amount <= 0 || Math.round(row.amount * 100) !== Number((row.amount * 100).toFixed(4)))) return fail(`${name}: enter a fee above 0.`);
    if (row.currency === "PKR" && row.amount !== null && !Number.isInteger(row.amount)) return fail(`${name}: enter whole rupees.`);
    if (row.active && row.amount === null && !(old && old.amount === null)) return fail(`${name}: enter the fee.`);
    if (row.frequency === "months" && !(Number.isInteger(row.months) && row.months! >= 1 && row.months! <= 120)) return fail(`${name}: enter the number of months (1 to 120).`);
    if (old && old.currency !== row.currency) return fail(`${name}: the currency of an existing category cannot change. Add a new category.`);
    if (old && isBaseType(old.type) && (row.frequency !== old.frequency)) return fail(`${name}: this category keeps its period. Add a new category for a different period.`);
    // Receipts carry the head name, so renaming a category that has its own head would split its history.
    if (old && !isBaseType(old.type) && incomeHeadFor(old.type, name) !== old.incomeHead) return fail(`${old.name}: the name is used on receipts and cannot change. Archive it and add a new category.`);
    const type = old?.type || newCategoryCode(name, row.currency, used);
    if (!old) used.push(type);
    tiers.push(finish({ id: old?.id || type, type, name, description: row.description.trim(), eligibility: row.eligibility.trim(), amount: row.amount, currency: row.currency, frequency: row.frequency, months: row.frequency === "months" ? row.months : null, onForm: row.onForm, active: row.active }));
  }
  if (current.some((t) => !tiers.some((x) => x.type === t.type))) return fail("A category cannot be deleted because members and receipts use it. Archive it instead.");
  const seen = new Set<string>();
  for (const t of tiers) for (const key of [`n:${t.name.toLowerCase()}`, `h:${t.incomeHead.toLowerCase()}`]) {
    if (seen.has(key)) return fail(`${t.name}: a category with this name already exists.`);
    seen.add(key);
  }
  if (!tiers.some((t) => t.active && t.onForm && t.amount)) return fail("Keep at least one category open for applications.");
  return { ok: true, tiers };
}
// Business listing packages. Every package has a member price and a price for everyone else, so membership is worth
// having. The office adds, changes and closes packages; a package code never changes because listings and receipts use it.
export type BusinessPackageKey = string;
export type BusinessFee = {
  key: BusinessPackageKey; name: string; /** Yearly price for a business whose owner is not a member. */ amount: number; memberAmount: number;
  /** One benefit on each line. */ benefits: string; /** Shown first in the directory. */ featured: boolean; /** Logo with the sponsors on the home page and Interviews page. */ homepage: boolean;
  /** Social media links on the listing. */ social: boolean; /** "Approved Business" mark. */ approvedMark: boolean; /** Discount coupons. */ coupons: boolean; /** Package level, 0 to 5. Not a customer rating. */ stars: number;
  /** Shown as a company in the business directory. A bazaar-only package has false. */ directory: boolean;
  /** Things this business can show in the bazaar at one time; 0 means none. */ items: number;
  /** Social media work given in one year: key of a promotion price, and how many. */ promo: Record<string, number>; active: boolean;
  price: string; memberPrice: string; incomeHead: string;
};
type SavedPackage = Partial<BusinessFee> & { key: string };
const PACKAGES = [
  { key: "basic", name: "Basic Listing", amount: 1000, benefits: "", featured: false, homepage: false, social: false, approvedMark: false, coupons: false, stars: 0, items: 0 },
  { key: "premium", name: "Premium Listing", amount: 5000, benefits: "Social media shoutout", featured: true, homepage: true, social: true, approvedMark: true, coupons: true, stars: 3, items: 0 },
  { key: "vip", name: "VIP Sponsor", amount: 15000, benefits: "Special newsletter inclusion", featured: true, homepage: true, social: true, approvedMark: true, coupons: true, stars: 5, items: 20 },
];
const BASE_PACKAGES = PACKAGES.map((x) => x.key);
export const isBasePackage = (key: string) => BASE_PACKAGES.includes(key);
/** 0 is a real price: the package is free. An old record without a price has no number at all. */
export const isPrice = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
export const packageRs = (n: number) => (n === 0 ? "Free" : `Rs. ${n.toLocaleString("en-US")} / year`);
/** The first three packages keep the income heads they always had; an added one is named after itself. */
export const businessHead = (key: string, name = key) => `Business Directory ${isBasePackage(key) ? key : name.trim()} Listing`;
export const BUSINESS_HEADS = BASE_PACKAGES.map((key) => businessHead(key));
export const benefitLines = (text: string) => String(text || "").split(/\n/).map((x) => x.trim()).filter(Boolean);
const countOf = (n: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(n) || 0)));
export const MAX_ITEMS = 200;
const readPromo = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).map(([k, n]) => [k, countOf(n, 365)] as [string, number]).filter(([k, n]) => /^[a-z0-9_]{2,60}$/.test(k) && n > 0).sort(([a], [b]) => a.localeCompare(b)));
const levelOf = (n: unknown) => Math.min(5, Math.max(0, Math.round(Number(n) || 0)));
/** What the website does by itself for a package. The cards, the form and the directory all read this one list. */
export function packageFeatures(p: Pick<BusinessFee, "featured" | "approvedMark" | "social" | "homepage" | "coupons" | "stars" | "items" | "directory">): Array<{ text: string; on: boolean; /** Not shown to visitors while this part of the website is closed. */ part?: "bazaar" | "coupons" }> {
  return [
    { text: "Your company in the business directory, with its own page", on: p.directory },
    { text: { basic: "Simple business card", premium: "Premium business card with scan code", vip: "Luxury gold business card with scan code" }[cardStyle(p)], on: true },
    { text: "Shown above Basic listings", on: p.featured }, { text: "Approved Business mark", on: p.approvedMark }, { text: "Your social media links on the listing", on: p.social },
    { text: p.items ? `Up to ${p.items} products or services in the Araian Bazaar, with photos and prices` : "Products in the Araian Bazaar", on: p.items > 0, part: "bazaar" },
    { text: "Discount coupons with a scan code", on: p.coupons, part: "coupons" }, { text: "Logo with our sponsors on the home page and Interviews page", on: p.homepage },
  ];
}
/** The three card designs. Stars choose the design, so one setting in Admin controls it. */
export type CardStyle = "basic" | "premium" | "vip";
export const cardStyle = (p?: Pick<BusinessFee, "stars">): CardStyle => (isTopPackage(p) ? "vip" : p && p.stars > 0 ? "premium" : "basic");
/** The top level gets the gold frame and the large sponsor card. */
export const isTopPackage = (p?: Pick<BusinessFee, "stars">) => Boolean(p && p.stars >= 5);
/** Directory order: raised packages first, then by stars, then by price. */
export const packageOrder = (p?: Pick<BusinessFee, "featured" | "stars" | "amount">) => (p ? (p.featured ? 1e13 : 0) + p.stars * 1e12 + p.amount : 0);
const finishPackage = (x: Omit<BusinessFee, "price" | "memberPrice" | "incomeHead">): BusinessFee => ({ ...x, price: packageRs(x.amount), memberPrice: packageRs(x.memberAmount), incomeHead: businessHead(x.key, x.name) });
/** Reads the approved packages. Records saved before member prices existed have one price, which stays the price for both. */
export function readBusinessFees(heads?: Array<{ name: string; defaultAmount: number | null; notes: string | null }> | null, saved?: SavedPackage[] | null): BusinessFee[] {
  const base = PACKAGES.map((d) => {
    const head = heads?.find((h) => h.name === businessHead(d.key)), row = saved?.find((x) => x?.key === d.key);
    const amount = isPrice(row?.amount) ? row!.amount! : head?.defaultAmount && head.defaultAmount > 0 ? Number(head.defaultAmount) : d.amount;
    return finishPackage({ key: d.key, name: row?.name || d.name, amount, memberAmount: isPrice(row?.memberAmount) ? row!.memberAmount! : amount, benefits: row?.benefits ?? head?.notes ?? d.benefits, featured: row?.featured ?? d.featured, homepage: row?.homepage ?? d.homepage, social: row?.social ?? d.social, approvedMark: row?.approvedMark ?? d.approvedMark, coupons: row?.coupons ?? d.coupons, stars: levelOf(row?.stars ?? d.stars), directory: row?.directory !== false, items: countOf(row?.items ?? d.items, MAX_ITEMS), promo: readPromo(row?.promo), active: row?.active !== false });
  });
  const added = (Array.isArray(saved) ? saved : []).filter((x) => x && /^p_[a-z0-9_]{1,40}$/.test(x.key) && isPrice(x.amount)).map((x) => finishPackage({ key: x.key, name: String(x.name || x.key), amount: Number(x.amount), memberAmount: isPrice(x.memberAmount) ? x.memberAmount : Number(x.amount), benefits: String(x.benefits || ""), featured: x.featured === true, homepage: x.homepage === true, social: x.social === true, approvedMark: x.approvedMark === true, coupons: x.coupons === true, stars: levelOf(x.stars), directory: x.directory !== false, items: countOf(x.items, MAX_ITEMS), promo: readPromo(x.promo), active: x.active !== false }));
  return [...base, ...added];
}
export type BusinessFeeInput = Pick<BusinessFee, "key" | "name" | "amount" | "memberAmount" | "benefits" | "featured" | "homepage" | "active"> & Partial<Pick<BusinessFee, "social" | "approvedMark" | "coupons" | "stars" | "directory" | "items" | "promo">>;
export function planBusinessFees(current: BusinessFee[], input: BusinessFeeInput[], rates?: PromoRate[]): { ok: true; packages: BusinessFee[] } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error }), used = current.map((x) => x.key), out: BusinessFee[] = [];
  for (const row of input) {
    const old = row.key ? current.find((x) => x.key === row.key) : undefined, name = row.name.trim();
    if (row.key && !old) return fail("A business package changed. Refresh the page and try again.");
    if (name.length < 3) return fail("Every business package needs a name.");
    for (const n of [row.amount, row.memberAmount]) if (!Number.isSafeInteger(n) || n < 0) return fail(`${name}: write both prices as whole rupees. 0 means free.`);
    if (row.memberAmount > row.amount) return fail(`${name}: the member price cannot be higher than the non-member price.`);
    if (old && !isBasePackage(old.key) && old.name !== name) return fail(`${old.name}: the name is used on receipts and cannot change. Close it and add a new package.`);
    let key = old?.key || "p_" + (name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "package");
    if (!old) { const start = key; for (let n = 2; used.includes(key); n++) key = `${start}_${n}`; used.push(key); }
    const promo = readPromo(row.promo ?? old?.promo);
    if (rates && Object.keys(promo).some((k) => !rates.some((r) => r.key === k))) return fail(`${name}: the social media work changed. Refresh the page and try again.`);
    if (out.some((x) => x.key === key)) return fail(`${name}: this package is in the list twice.`);
    if (out.some((x) => x.name.toLowerCase() === name.toLowerCase())) return fail(`${name}: a package with this name already exists.`);
    out.push(finishPackage({ key, name, amount: row.amount, memberAmount: row.memberAmount, benefits: benefitLines(row.benefits).join("\n"), featured: row.featured, homepage: row.homepage, social: row.social ?? old?.social ?? false, approvedMark: row.approvedMark ?? old?.approvedMark ?? false, coupons: row.coupons ?? old?.coupons ?? false, stars: levelOf(row.stars ?? old?.stars), directory: row.directory ?? old?.directory ?? true, items: countOf(row.items ?? old?.items, MAX_ITEMS), promo, active: row.active }));
  }
  if (current.some((x) => !out.some((y) => y.key === x.key))) return fail("A business package cannot be deleted because listings and receipts use it. Close it instead.");
  if (!out.some((x) => x.active)) return fail("Keep at least one business package open.");
  return { ok: true, packages: out };
}
// The rate card: what one piece of social media work costs. The same list prices single orders and tells what a package holds.
export type PromoRate = { key: string; name: string; /** Price for a business whose owner is not a member; 0 means not priced yet. */ amount: number; memberAmount: number; active: boolean };
const RATES: PromoRate[] = [["post", "Post on all our social media pages"], ["story", "Story or status"], ["video", "Short video on YouTube and reels"], ["interview", "Business interview on YouTube"], ["banner", "Banner on the home page, 1 month"]].map(([key, name]) => ({ key, name, amount: 0, memberAmount: 0, active: true }));
const isBaseRate = (key: string) => RATES.some((r) => r.key === key);
export function readPromoRates(saved?: unknown): PromoRate[] {
  const rows = (Array.isArray(saved) ? saved : []).filter((x: any) => x && /^[a-z0-9_]{2,60}$/.test(String(x.key))).map((x: any) => ({ key: String(x.key), name: String(x.name || x.key), amount: countOf(x.amount, 1e8), memberAmount: countOf(x.memberAmount, 1e8), active: x.active !== false }));
  return [...RATES.map((d) => rows.find((x) => x.key === d.key) || d), ...rows.filter((x) => !isBaseRate(x.key))];
}
export type PromoRateInput = PromoRate;
export function planPromoRates(current: PromoRate[], input: PromoRateInput[]): { ok: true; rates: PromoRate[] } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error }), used = current.map((x) => x.key), out: PromoRate[] = [];
  for (const row of input) {
    const name = row.name.trim(), old = row.key ? current.find((x) => x.key === row.key) : undefined;
    if (row.key && !old) return fail("The promotion prices changed. Refresh the page and try again.");
    if (name.length < 3) return fail("Every promotion price needs a name.");
    for (const n of [row.amount, row.memberAmount]) if (!Number.isSafeInteger(n) || n < 0) return fail(`${name}: write both prices as whole rupees.`);
    if (Boolean(row.amount) !== Boolean(row.memberAmount)) return fail(`${name}: write both prices, or leave both empty.`);
    if (row.memberAmount > row.amount) return fail(`${name}: the member price cannot be higher than the non-member price.`);
    let key = old?.key || "r_" + (name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "work");
    if (!old) { const start = key; for (let n = 2; used.includes(key); n++) key = `${start}_${n}`; used.push(key); }
    if (out.some((x) => x.key === key || x.name.toLowerCase() === name.toLowerCase())) return fail(`${name}: this promotion price is in the list twice.`);
    out.push({ key, name, amount: row.amount, memberAmount: row.memberAmount, active: row.active });
  }
  if (current.some((x) => !out.some((y) => y.key === x.key))) return fail("A promotion price cannot be deleted because packages use it. Close it instead.");
  return { ok: true, rates: out };
}
/** "12 x Story or status every year" for the package cards. */
export const promoLines = (p: Pick<BusinessFee, "promo">, rates: PromoRate[]) => rates.filter((r) => p.promo[r.key] > 0).map((r) => `${p.promo[r.key]} × ${r.name}, every year`);
/** What the social media work of a package costs when bought one by one. Worked out from the rate card, never typed. */
export const promoWorth = (p: Pick<BusinessFee, "promo">, rates: PromoRate[]) => rates.reduce((sum, r) => sum + (p.promo[r.key] || 0) * r.amount, 0);
/** Starting points the office can load into the form and change. Nothing is saved until it is submitted. */
export const SUGGESTED_RATES: Record<string, [member: number, other: number]> = { post: [1500, 3000], story: [500, 1000], video: [3000, 6000], interview: [5000, 10000], banner: [5000, 10000] };
export const SUGGESTED_PACKAGES: BusinessFeeInput[] = [
  { key: "basic", name: "Basic Listing", memberAmount: 5000, amount: 10000, featured: false, homepage: false, social: false, approvedMark: false, coupons: false, stars: 0, items: 0, promo: { post: 1 }, active: true, benefits: "" },
  { key: "premium", name: "Premium Listing", memberAmount: 10000, amount: 20000, featured: true, homepage: true, social: true, approvedMark: true, coupons: true, stars: 3, items: 0, promo: { post: 4, story: 4 }, active: true, benefits: "" },
  { key: "vip", name: "VIP Sponsor", memberAmount: 15000, amount: 40000, featured: true, homepage: true, social: true, approvedMark: true, coupons: true, stars: 5, items: 20, promo: { post: 12, story: 12, video: 2, interview: 1 }, active: true, benefits: "First place in the directory\nLarge sponsor logo, before all others" },
];
// Araian Bazaar: who may list a product, for how long and at what fee. One record, changed in Settings, Fees.
export type BazaarTerms = {
  /** Listing fee of a person who is not a member, for one period. */ amount: number; /** 0 means free for approved members. */ memberAmount: number;
  /** Length of one paid period. */ months: number; /** Products at one time with a paid listing. */ items: number;
  /** Products at one time for a member who lists free. */ memberItems: number; /** Days a free product stays before the member shows it again. */ memberDays: number;
};
export const BAZAAR_HEAD = "Araian Bazaar Listing";
const BAZAAR: BazaarTerms = { amount: 5000, memberAmount: 0, months: 3, items: 5, memberItems: 5, memberDays: 60 }; // decided on 24 December 2026
const BAZAAR_LIMITS: Array<[keyof BazaarTerms, number, number, string]> = [["amount", 1, 1e8, "Write the non-member fee as whole rupees above 0."], ["memberAmount", 0, 1e8, "Write the member fee as whole rupees, or 0 for free."], ["months", 1, 24, "The paid period must be 1 to 24 months."], ["items", 1, MAX_ITEMS, `Products of a paid listing must be 1 to ${MAX_ITEMS}.`], ["memberItems", 1, MAX_ITEMS, `Products of a member must be 1 to ${MAX_ITEMS}.`], ["memberDays", 1, 365, "Days of a free product must be 1 to 365."]];
export const bazaarProblem = (t: BazaarTerms) => BAZAAR_LIMITS.find(([k, min, max]) => !Number.isSafeInteger(t[k]) || t[k] < min || t[k] > max)?.[3] || (t.memberAmount > t.amount ? "The member fee cannot be higher than the non-member fee." : "");
export const readBazaarTerms = (saved?: any): BazaarTerms => { const t = Object.fromEntries(BAZAAR_LIMITS.map(([k]) => [k, Number(saved?.[k] ?? BAZAAR[k])])) as BazaarTerms; return bazaarProblem(t) ? { ...BAZAAR } : t; };
const monthsText = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;
export const bazaarText = (t: BazaarTerms) => ({
  member: t.memberAmount ? `Rs. ${t.memberAmount.toLocaleString("en-US")} for ${monthsText(t.months)}, ${t.items} products at one time` : `Free, ${t.memberItems} products at one time, ${t.memberDays} days each`,
  other: `Rs. ${t.amount.toLocaleString("en-US")} for ${monthsText(t.months)}, ${t.items} products at one time`,
});
/** Plain "category: fee" pairs, so the finance audit trail lists exactly what changed. */
export function feeSummary(tiers: MembershipFee[], executiveFee: number | null, business: BusinessFee[] = [], rates: PromoRate[] = [], bazaar?: BazaarTerms): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of tiers) out[t.name] = [t.fee, t.active ? "" : "archived", t.active && !t.onForm ? "office only" : ""].filter(Boolean).join(", ");
  if (executiveFee) out["Executive Member contribution"] = `Rs. ${executiveFee.toLocaleString("en-US")} / year`;
  for (const b of business) out[`Business: ${b.name}`] = `member ${b.memberPrice}, non-member ${b.price}${b.active ? "" : ", closed"}`;
  for (const r of rates) if (r.amount) out[`Promotion: ${r.name}`] = `member Rs. ${r.memberAmount.toLocaleString("en-US")}, non-member Rs. ${r.amount.toLocaleString("en-US")}${r.active ? "" : ", closed"}`;
  if (bazaar) { const t = bazaarText(bazaar); out["Araian Bazaar: member"] = t.member; out["Araian Bazaar: non-member"] = t.other; }
  return out;
}
