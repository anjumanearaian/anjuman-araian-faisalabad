// GOV-03/14 frontend copy (keep identical to backend/lib/membershipCategory.ts). Single source for membership category codes and their public labels.
// The stored code "ordinary" is the long-standing internal key for the Annual category
// (Finance receipts and reconciliation already map "Annual Membership Fee" to it).
// It is never shown to people: every label says "Annual Member".
export const MEMBERSHIP_CODES = ["ordinary", "life", "overseas", "overseas_life", "patron"] as const;
/** Categories offered for new members and corrections. "patron" is kept only to read old records. */
export const SELECTABLE_MEMBERSHIP_CODES = ["life", "ordinary", "overseas_life", "overseas"] as const;
export const isOverseasCategory = (code: unknown) => code === "overseas" || code === "overseas_life";
export type MembershipCode = (typeof MEMBERSHIP_CODES)[number];

const ALIASES: Record<string, MembershipCode> = {
  ordinary: "ordinary", "ordinary member": "ordinary", annual: "ordinary", "annual member": "ordinary", "annual membership": "ordinary", regular: "ordinary", "regular / annual member": "ordinary",
  life: "life", lifetime: "life", "life member": "life", "lifetime member": "life", "life membership": "life", "lifetime membership": "life",
  patron: "patron", "patron member": "patron",
  overseas: "overseas", "overseas member": "overseas", "overseas annual": "overseas", "overseas annual member": "overseas", "overseas annual membership": "overseas",
  overseas_life: "overseas_life", "overseas life": "overseas_life", "overseas lifetime": "overseas_life", "overseas life member": "overseas_life", "overseas lifetime member": "overseas_life", "overseas lifetime membership": "overseas_life",
};

/** Maps any stored or typed spelling to the canonical code; null when it is not a known category. */
export function canonicalMembershipType(value: unknown): MembershipCode | null {
  const key = String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return ALIASES[key] ?? null;
}

const LABELS: Record<MembershipCode, string> = { ordinary: "Annual Member", life: "Lifetime Member", overseas: "Overseas Annual Member", overseas_life: "Overseas Lifetime Member", patron: "Patron Member" };

export function membershipLabel(value: unknown): string {
  const code = canonicalMembershipType(value);
  return code ? LABELS[code] : "Member";
}

/** Zod-friendly preprocessor: accepts legacy spellings such as "Patron" or "Annual Member". */
export function membershipCodeInput(value: unknown): unknown {
  return canonicalMembershipType(value) ?? value;
}
