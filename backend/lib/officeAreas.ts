// GOV-01/09: the parts of the office and the rule that connects every office address to a part.
// One list for the server, the account form and the menu. An address that is not listed here is refused for a limited account.
export type AreaKey = "members" | "matrimonial" | "business" | "bazaar" | "content" | "website" | "finance" | "governance" | "messages";
/** Every power is one switch. "see" opens the part; the others are of no use without it. */
export type Power = "see" | "edit" | "approve" | "remove";
export type Access = Partial<Record<AreaKey, Power[]>>;
type Area = { key: AreaKey; name: string; text: string; powers: Partial<Record<Power, string>> };
export const OFFICE_AREAS: Area[] = [
  { key: "members", name: "Members", text: "Member records, cards, documents and saved forms.", powers: { see: "See records, CNIC and saved forms", edit: "Add and correct members", approve: "Approve or reject, and accept changes" } },
  { key: "matrimonial", name: "Matrimonial", text: "Rishta files, private photos and CNIC, matching and interests.", powers: { see: "See files, photos and CNIC", edit: "Add and correct files, print and send letters", approve: "Approve or reject, show or hide, forward interests, close files", remove: "Remove files" } },
  { key: "business", name: "Business directory", text: "Companies, coupons, promotion and services of members.", powers: { see: "See companies and services", edit: "Add and correct companies, coupons and categories", approve: "Approve or reject companies and services", remove: "Archive or remove" } },
  { key: "bazaar", name: "Araian Bazaar", text: "Products and sellers, also while the bazaar is closed to visitors.", powers: { see: "See products and sellers", edit: "Add and correct products", approve: "Approve or reject products and sellers", remove: "Remove products" } },
  { key: "content", name: "News and gallery", text: "News, events, photos and videos.", powers: { see: "See all posts and drafts", edit: "Write, correct and publish", remove: "Remove posts and photos" } },
  { key: "website", name: "Website settings", text: "Website text, offices, leaders' messages, interviews and visitors.", powers: { see: "See the settings", edit: "Change text, offices and messages", approve: "Open and close parts of the website", remove: "Remove offices and people" } },
  { key: "finance", name: "Finance and fees", text: "Payment slips, accounts and receipts.", powers: { see: "See payments and accounts", edit: "Record payments and propose fees", approve: "Accept or return payments, confirm transfers" } },
  { key: "governance", name: "Governance", text: "Cabinet, committees, posts and meetings. It also needs to see Members.", powers: { see: "See cabinet, committees and meetings", edit: "Add and correct posts and meetings", approve: "Finish the minutes of a meeting", remove: "Remove or bring back posts and committees" } },
  { key: "messages", name: "Messages", text: "Letters and questions sent to the office.", powers: { see: "Read messages", edit: "Answer messages", remove: "Remove messages" } },
];
/** Never a switch: these stay with the Super Admin. */
export const ONLY_SUPER_ADMIN = "People and access, backups, archiving a member, old membership records, cancelling or correcting a posted payment, and the final approval of fees (also the Finance Secretary).";
const ORDER: Power[] = ["see", "edit", "approve", "remove"];
export const powersOf = (key: AreaKey): Power[] => { const a = OFFICE_AREAS.find((x) => x.key === key)!; return ORDER.filter((p) => a.powers[p]); };
const all = (...keys: AreaKey[]): Access => Object.fromEntries(keys.map((k) => [k, powersOf(k)]));
/** Ready choices for the form. */
export const ACCESS_SETS: Array<{ name: string; access: Access }> = [
  { name: "Matrimonial office", access: all("matrimonial") },
  { name: "Member office", access: all("members", "messages") },
  { name: "Business and bazaar", access: all("business", "bazaar") },
  { name: "News and website", access: all("content", "website") },
  { name: "See everything, change nothing", access: Object.fromEntries(OFFICE_AREAS.map((a) => [a.key, ["see"]])) },
  { name: "All on", access: all(...OFFICE_AREAS.map((a) => a.key)) },
  { name: "All off", access: {} },
];
/** Keeps only known parts and powers, and adds what a chosen power cannot work without. */
export function cleanAccess(value: unknown): Access {
  const v = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}, out: Access = {};
  for (const { key } of OFFICE_AREAS) { const list = Array.isArray(v[key]) ? (v[key] as unknown[]) : [], on = powersOf(key).filter((p) => list.includes(p)); if (on.length) out[key] = on.includes("see") ? on : ["see", ...on]; }
  if (out.governance && !out.members) out.members = ["see"];
  return out;
}
/** "work": any power beyond seeing. */
export const can = (access: Access | null | undefined, area: AreaKey, power: Power | "work" = "see") => !access || Boolean(power === "work" ? access[area]?.some((p) => p !== "see") : access[area]?.includes(power));

/** The power that one change needs. What decides about a record is "approve"; what takes a record away is "remove"; the rest is "edit". */
export function powerFor(method: string, p: string, body?: any): Power {
  if (/^GET$|^HEAD$|^OPTIONS$/i.test(method) || p === "finance/report") return "see";
  if (/^members\/[^/]+$/.test(p) && /^DELETE$/i.test(method)) return "approve";
  if (/^DELETE$/i.test(method) || /^(businesses\/[^/]+\/archive|governance\/.*\/restore)$/.test(p)) return "remove";
  if (/\/(status|review|reviews|decision|confirm|finalize-minutes|recorded-payment|membership-category|office-processing|photo-check|candidate-consent|legacy-consent|fee-waiver|service-fee|check)$/.test(p) || /^(site-parts|members\/import|shop\/admin\/sellers\/[^/]+|matrimonial\/match-requests\/[^/]+\/admin)$/.test(p)) return /^messages\//.test(p) ? "edit" : "approve";
  if (p === "matrimonial-lifecycle" && body?.action === "complete_connection") return "approve";
  return "edit";
}
/** Fields that decide about a record. Changing one inside an ordinary form needs "approve" too. */
export const DECISION_FIELDS = ["status", "paymentStatus", "verificationStatus", "showOnPortal", "isFeatured", "featured", "isActive", "isArchived"] as const;
/** The record that an ordinary form changes, so its decision fields can be compared. */
export function editedRecord(method: string, p: string): { table: "Member" | "Matrimonial" | "Business"; id: string } | null {
  const m = /^(PUT|PATCH)$/i.test(method) && /^(members|matrimonial|businesses)\/([^/]+)$/.exec(p);
  return m ? { table: ({ members: "Member", matrimonial: "Matrimonial", businesses: "Business" } as const)[m[1] as "members"], id: decodeURIComponent(m[2]) } : null;
}
export function decides(body: any, before: Record<string, unknown> | null): boolean {
  if (!body || typeof body !== "object") return false;
  // A new record waits for a decision unless the officer may decide.
  const start: Record<string, string[]> = { status: ["pending", "draft"], paymentStatus: ["pending", "submitted"], verificationStatus: ["unverified", "pending"], showOnPortal: ["false"], isFeatured: ["false"], featured: ["false"], isActive: ["true"], isArchived: ["false"] };
  return DECISION_FIELDS.some((k) => { const v = body[k]; if (v === undefined || v === null || v === "") return false; if (before && k === "status" && v === "pending") return false; /* sent back for approval */ return before ? k in before && String(before[k] ?? "") !== String(v) : !start[k].includes(String(v)); });
}

// First match wins.
const RULES: Array<{ path: RegExp; areas: AreaKey[] }> = [
  { path: /^(members|member-changes|forms)(\/|$)/, areas: ["members"] },
  { path: /^data-hub\/(health|executive-dues|complete-file|cards-today)/, areas: ["members"] },
  { path: /^matrimonial(-lifecycle)?(\/|$)/, areas: ["matrimonial"] },
  { path: /^(businesses|service-listings)(\/|$)/, areas: ["business"] },
  { path: /^coupons\/office\//, areas: ["business"] },
  { path: /^shop\/admin\/(items|sellers)(\/|$)/, areas: ["bazaar"] },
  { path: /^shop\/admin\/business\/[^/]+\/items$/, areas: ["bazaar"] },
  { path: /^shop\/admin\/(business\/[^/]+\/(account|promotions)|promotions\/[^/]+)$/, areas: ["business"] },
  { path: /^shop\/admin(\/business\/[^/]+)?$/, areas: ["business", "bazaar"] },
  { path: /^(content|media)(\/|$)/, areas: ["content"] },
  { path: /^(site-parts|members\/import|site-content|leadership|overseas|visits|settings)(\/|$)/, areas: ["website"] },
  { path: /^(finance|fees|revenue|dollar-rate)(\/|$)/, areas: ["finance"] },
  { path: /^data-hub\/accounts-file/, areas: ["finance"] },
  { path: /^governance(\/|$)/, areas: ["governance"] },
  { path: /^messages(\/|$)/, areas: ["messages"] },
];
// Used by every officer whatever the part: own account, uploads of files, and files with their own check.
const COMMON = /^(office-accounts\/me|upload|files\/[^/]+|health)$/;
// Pages that every visitor may read or send. Without the part, the officer is answered like any visitor.
const PUBLIC = /^(settings|homepage(\/.*)?|activities|events|services|members|site-content|overseas(\/countries)?|media|content\/published|leadership(\/(profiles|messages))?|governance\/public\/.*|data-hub\/public\/.*|businesses\/(published|offers|offer\/[^/]+|categories|price-group|profile\/[^/]+|submit)|service-listings\/published|shop\/(front|item\/.*|contact\/.*)|coupons\/number\/[^/]+|matrimonial\/(cards|card\/[^/]+|public-stats)|messages\/public\/.*|share-preview|go|auth\/google\/config|dollar-rate)$/;
export type Decision = "yes" | "visitor" | "see_only" | "no";
/** `path` without "/api/". */
export const addressOf = (path: string) => path.split("?")[0].replace(/^\/+(api\/+)?|\/+$/g, "");
export function officeDecision(access: Access, method: string, path: string, body?: any): Decision {
  const p = addressOf(path), reads = /^(GET|HEAD|OPTIONS)$/i.test(method), rule = RULES.find((r) => r.path.test(p));
  if (COMMON.test(p)) return "yes";
  const power = powerFor(method, p, body);
  if (rule?.areas.some((a) => can(access, a, power))) return "yes";
  // Sending as a visitor is only for the public forms; saving settings or members is never one.
  if (reads ? PUBLIC.test(p) : /^(visits|messages(\/public\/.*)?|businesses\/submit|shop\/(item|contact)\/.*|auth\/.*)$/.test(p)) return "visitor";
  return rule?.areas.some((a) => can(access, a, "see")) ? "see_only" : "no";
}
export const REFUSED = { see_only: "This power is off for your account. You can see this part, but not do this step. Ask the Super Admin.", no: "Your account does not have access to this part. Ask the Super Admin." } as const;
/** Private documents follow the part they belong to. */
export function mayOpenDocument(access: Access | null | undefined, category: string): boolean {
  if (!access) return true;
  if (category.startsWith("finance-")) return can(access, "finance");
  if (category === "business-payment-proof") return can(access, "business") || can(access, "finance");
  if (category === "member-paymentProofUrl") return can(access, "members") || can(access, "finance");
  return can(access, "members");
}
