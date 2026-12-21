// AEA-068 Historical Membership policy (Master Policy PR #117; GOV-03/05/09/14/15/16 proposed).
// Pure functions: no database access, so the rules are unit-tested independently.
// Historical recognition is an administrative membership decision. It never reads,
// requires, sets or infers any payment / finance value (HM-02).

export const HISTORICAL_SOURCE_TYPES = ["original_register", "csv_import", "membership_card", "minutes_decision", "office_attestation"] as const;
export type HistoricalSourceType = typeof HISTORICAL_SOURCE_TYPES[number];

// HM-05: historical origin never overrides these states; they need their own reviewed workflow.
export const HISTORICAL_BLOCKED_STATUSES = ["suspended", "expired", "deceased", "inactive"] as const;
export const HISTORICAL_REVIEWABLE_STATUSES = ["pending", "rejected", "approved"] as const;

export type HistoricalDecisionCheck =
  | { ok: true }
  | { ok: false; code: "ARCHIVED" | "STATUS_NOT_ELIGIBLE" | "ALREADY_HISTORICAL"; message: string };

export function historicalApprovalAllowed(m: { status: string; isArchived: boolean; membershipBasis?: string | null }): HistoricalDecisionCheck {
  if (m.isArchived) return { ok: false, code: "ARCHIVED", message: "Archived records must be restored by Super Admin first." };
  if (m.membershipBasis === "historical") return { ok: false, code: "ALREADY_HISTORICAL", message: "This member is already an approved historical member." };
  if ((HISTORICAL_BLOCKED_STATUSES as readonly string[]).includes(m.status))
    return { ok: false, code: "STATUS_NOT_ELIGIBLE", message: `A ${m.status} membership is not restored by historical recognition. Use the dedicated status review first.` };
  if (!(HISTORICAL_REVIEWABLE_STATUSES as readonly string[]).includes(m.status))
    return { ok: false, code: "STATUS_NOT_ELIGIBLE", message: "This membership status requires a separate review." };
  return { ok: true };
}

// Normalized 13-digit CNIC or "" when the stored value is incomplete/legacy.
export function normalizedCnic(v: unknown): string {
  const digits = String(v ?? "").replace(/\D/g, "");
  return digits.length === 13 ? digits : "";
}

export function formatCnic(v: unknown): string {
  const d = normalizedCnic(v);
  return d ? `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}` : "";
}

export function validAdmissionDate(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true;
  const s = String(v);
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (y < 1900 || y > new Date().getUTCFullYear()) return false;
  if (m !== undefined && (m < 1 || m > 12)) return false;
  if (d !== undefined) { const dt = new Date(Date.UTC(y, m - 1, d)); if (dt.getUTCDate() !== d || dt > new Date()) return false; }
  return true;
}

// Card / QR / portal: an approved historical basis satisfies membership verification without
// any finance clearance; every identity, consent and completeness rule still applies.
export function membershipVerified(m: { paymentStatus?: unknown; membershipBasis?: unknown }): boolean {
  if (m.membershipBasis === "historical") return true;
  return ["received", "verified", "recorded"].includes(String(m.paymentStatus ?? "").trim());
}
