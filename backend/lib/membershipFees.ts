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
// Business listing packages. The three package codes are fixed because the directory order and badges use them; the
// yearly fee and the benefits are set by the office. Each package is one Finance income head: amount and notes.
export type BusinessPackageKey = "basic" | "premium" | "vip";
export type BusinessFee = { key: BusinessPackageKey; name: string; amount: number; benefits: string; price: string; incomeHead: string };
const PACKAGES: Array<[BusinessPackageKey, string, number, string]> = [
  ["basic", "Basic Listing", 1000, "Standard business listing in the directory."],
  ["premium", "Premium Listing", 5000, "Featured on top, highlighted badge, social media shoutout."],
  ["vip", "VIP Sponsor", 15000, "Banner on Homepage, VIP badge, special newsletter inclusion."],
];
export const businessHead = (key: string) => `Business Directory ${key} Listing`;
export const BUSINESS_HEADS = PACKAGES.map(([key]) => businessHead(key));
export function readBusinessFees(saved?: Array<{ name: string; defaultAmount: number | null; notes: string | null }> | null): BusinessFee[] {
  return PACKAGES.map(([key, name, amount, benefits]) => {
    const head = saved?.find((h) => h.name === businessHead(key)), fee = head?.defaultAmount && head.defaultAmount > 0 ? Number(head.defaultAmount) : amount;
    return { key, name, amount: fee, benefits: head?.notes || benefits, price: `Rs. ${fee.toLocaleString("en-US")} / year`, incomeHead: businessHead(key) };
  });
}
/** Plain "category: fee" pairs, so the finance audit trail lists exactly what changed. */
export function feeSummary(tiers: MembershipFee[], executiveFee: number | null, business: BusinessFee[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of tiers) out[t.name] = [t.fee, t.active ? "" : "archived", t.active && !t.onForm ? "office only" : ""].filter(Boolean).join(", ");
  if (executiveFee) out["Executive Member contribution"] = `Rs. ${executiveFee.toLocaleString("en-US")} / year`;
  for (const b of business) out[`Business: ${b.name}`] = b.price;
  return out;
}
