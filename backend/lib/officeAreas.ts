// GOV-01/09: the parts of the office and the rule that connects every office address to a part.
// One list for the server, the account form and the menu. An address that is not listed here is refused for a limited account.
export type AreaKey = "members" | "matrimonial" | "business" | "bazaar" | "content" | "website" | "finance" | "governance" | "messages";
export type Level = "see" | "work";
export type Access = Partial<Record<AreaKey, Level>>;
export const OFFICE_AREAS: Array<{ key: AreaKey; name: string; text: string }> = [
  { key: "members", name: "Members", text: "Member records, approvals, cards, documents and saved forms." },
  { key: "matrimonial", name: "Matrimonial", text: "Candidate files, private photos and CNIC, matching, interests and closing a file." },
  { key: "business", name: "Business directory", text: "Companies, categories, coupons, promotion and services of members." },
  { key: "bazaar", name: "Araian Bazaar", text: "Products and sellers." },
  { key: "content", name: "News and gallery", text: "News, events, photos and videos." },
  { key: "website", name: "Website settings", text: "Website text, offices, leaders' messages, interviews, visitors, and opening or closing parts." },
  { key: "finance", name: "Finance and fees", text: "Payment slips, accounts, receipts and fee proposals." },
  { key: "governance", name: "Governance", text: "Cabinet, committees, posts and meetings. It also needs to see Members." },
  { key: "messages", name: "Messages", text: "Letters and questions sent to the office." },
];
/** Ready choices for the form. */
export const ACCESS_SETS: Array<{ name: string; access: Access }> = [
  { name: "Rishta office", access: { matrimonial: "work" } },
  { name: "Member office", access: { members: "work", messages: "work" } },
  { name: "Business and bazaar", access: { business: "work", bazaar: "work" } },
  { name: "News and website", access: { content: "work", website: "work" } },
  { name: "See everything, change nothing", access: Object.fromEntries(OFFICE_AREAS.map((a) => [a.key, "see"])) as Access },
];
/** Keeps only known parts and levels, and adds what a chosen part cannot work without. */
export function cleanAccess(value: unknown): Access {
  const v = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}, out: Access = {};
  for (const { key } of OFFICE_AREAS) if (v[key] === "see" || v[key] === "work") out[key] = v[key] as Level;
  if (out.governance && !out.members) out.members = "see";
  return out;
}
export const can = (access: Access | null | undefined, area: AreaKey, level: Level = "see") => !access || access[area] === "work" || (level === "see" && access[area] === "see");

// First match wins. `read`: a POST that only reads.
const RULES: Array<{ path: RegExp; areas: AreaKey[]; read?: boolean }> = [
  { path: /^(members|member-changes|forms)(\/|$)/, areas: ["members"] },
  { path: /^data-hub\/(health|executive-dues|complete-file)/, areas: ["members"] },
  { path: /^matrimonial(-lifecycle)?(\/|$)/, areas: ["matrimonial"] },
  { path: /^(businesses|service-listings)(\/|$)/, areas: ["business"] },
  { path: /^coupons\/office\//, areas: ["business"] },
  { path: /^shop\/admin\/(items|sellers)(\/|$)/, areas: ["bazaar"] },
  { path: /^shop\/admin\/business\/[^/]+\/items$/, areas: ["bazaar"] },
  { path: /^shop\/admin\/(business\/[^/]+\/(account|promotions)|promotions\/[^/]+)$/, areas: ["business"] },
  { path: /^shop\/admin(\/business\/[^/]+)?$/, areas: ["business", "bazaar"] },
  { path: /^(content|media)(\/|$)/, areas: ["content"] },
  { path: /^(site-parts|site-content|leadership|overseas|visits|settings)(\/|$)/, areas: ["website"] },
  { path: /^finance\/report$/, areas: ["finance"], read: true },
  { path: /^(finance|fees|revenue)(\/|$)/, areas: ["finance"] },
  { path: /^governance(\/|$)/, areas: ["governance"] },
  { path: /^messages(\/|$)/, areas: ["messages"] },
];
// Used by every officer whatever the part: own account, uploads of files, and files with their own check.
const COMMON = /^(office-accounts\/me|upload|files\/[^/]+|health)$/;
// Pages that every visitor may read or send. Without the part, the officer is answered like any visitor.
const PUBLIC = /^(settings|homepage(\/.*)?|activities|events|services|members|site-content|overseas|media|content\/published|leadership(\/(profiles|messages))?|governance\/public\/.*|data-hub\/public\/.*|businesses\/(published|offers|offer\/[^/]+|categories|price-group|profile\/[^/]+|submit)|service-listings\/published|shop\/(front|item\/.*|contact\/.*)|coupons\/number\/[^/]+|matrimonial\/(cards|card\/[^/]+|public-stats)|messages\/public\/.*|share-preview|go)$/;
export type Decision = "yes" | "visitor" | "see_only" | "no";
/** `path` without "/api/". */
export function officeDecision(access: Access, method: string, path: string): Decision {
  const p = path.replace(/^\/+(api\/+)?|\/+$/g, ""), reads = /^(GET|HEAD|OPTIONS)$/i.test(method), rule = RULES.find((r) => r.path.test(p));
  if (COMMON.test(p)) return "yes";
  const level: Level = reads || rule?.read ? "see" : "work";
  if (rule?.areas.some((a) => can(access, a, level))) return "yes";
  // Sending as a visitor is only for the public forms; saving settings or members is never one.
  if (reads ? PUBLIC.test(p) : /^(visits|messages(\/public\/.*)?|businesses\/submit|shop\/(item|contact)\/.*|auth\/.*)$/.test(p)) return "visitor";
  return rule?.areas.some((a) => can(access, a, "see")) ? "see_only" : "no";
}
export const REFUSED = { see_only: "You can only see this part. Ask the Super Admin if you need to change something here.", no: "Your account does not have access to this part. Ask the Super Admin." } as const;
/** Private documents follow the part they belong to. */
export function mayOpenDocument(access: Access | null | undefined, category: string): boolean {
  if (!access) return true;
  if (category.startsWith("finance-")) return can(access, "finance");
  if (category === "business-payment-proof") return can(access, "business") || can(access, "finance");
  if (category === "member-paymentProofUrl") return can(access, "members") || can(access, "finance");
  return can(access, "members");
}
