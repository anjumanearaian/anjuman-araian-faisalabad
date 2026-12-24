// AEA-MAT-04 / Matrimonial 2.0 §5, §11, §22, §23. GOV-03/09/12. Pure rules, unit-tested.
// Privacy rights (pause, withdraw consent, report a concern) are NEVER conditional on payment.
export const VISIBILITY_ACTIONS = ["pause", "withdraw", "resume"] as const;
export const CONCERN_CATEGORIES = ["harassment", "impersonation", "fake_profile", "misuse_of_information", "coercion", "asking_money", "payment", "other"] as const;
export const CONCERN_STATES = ["received", "under_review", "action_taken", "resolved", "dismissed"] as const;
// Evidence-based reference outcomes (no subjective ratings of people).
export const REFERENCE_OUTCOMES = ["verified", "partially_verified", "unable_to_verify", "discrepancy_identified"] as const;
export const REFERENCE_OUTCOME_LABELS: Record<string, { en: string; ur: string }> = {
  verified: { en: "Verified", ur: "تصدیق شدہ" },
  partially_verified: { en: "Partially verified", ur: "جزوی تصدیق" },
  unable_to_verify: { en: "Unable to verify", ur: "تصدیق ممکن نہیں" },
  discrepancy_identified: { en: "Discrepancy identified", ur: "تضاد پایا گیا" },
};
export function concernTransitionAllowed(previous: string, next: string): boolean {
  if (!CONCERN_STATES.some(s => s === next) || previous === next) return false;
  if (previous === "resolved" || previous === "dismissed") return false; // closed cases are appealed as a new concern
  return true;
}
// Scoped public wording for the verification state (Matrimonial 2.0 §4, §9): name exactly what was checked.
export function scopedVerificationLabel(state: unknown): { en: string; ur: string; scope: string } | null {
  if (state === "identity_checked") return { en: "Identity documents checked by the Anjuman office", ur: "شناختی دستاویزات کی انجمن دفتر سے جانچ", scope: "identity_documents" };
  if (state === "committee_verified") return { en: "Identity and details reviewed by the Anjuman committee", ur: "شناخت اور کوائف کی انجمن کمیٹی سے جانچ", scope: "committee_review" };
  return null;
}
export const VERIFICATION_LIMITATION_EN = "This shows only the checks listed. It is not a guarantee of character, conduct or of any information not checked.";
export const VERIFICATION_LIMITATION_UR = "یہ صرف درج شدہ جانچ کی نشاندہی کرتا ہے۔ یہ کسی کے کردار، رویے یا غیر جانچی گئی معلومات کی ضمانت نہیں۔";
