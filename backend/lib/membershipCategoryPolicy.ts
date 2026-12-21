// GOV-03/04/11/14/15: distinguish a correction of an already-paid historical
// category from a new category application. Never infer a payment or fee waiver.
export type CategoryMode = "new_review" | "historical_correction" | "posted_receipt_correction";
type Current = { status: string; paymentStatus: string; approvedAt: Date | null };
type Input = { type: string; mode?: CategoryMode; confirmedHistoricalCategory?: boolean; historicalReference?: string };
type CategoryDecision =
  | { ok: true; preservedHistorical: boolean; data: { membershipType: string; status?: string; paymentStatus?: string; showOnWeb?: boolean; showOnPortal?: boolean } }
  | { ok: false; error: string };

export function planMembershipCategoryCorrection(current: Current, input: Input, hasFinancialConflict: boolean): CategoryDecision {
  if (input.mode === "posted_receipt_correction") return {ok:false,error:"Use the dedicated posted receipt reconciliation with verified financial evidence."};
  if (!["pending", "approved"].includes(current.status)) return { ok: false, error: "Only active approved or pending applications can be corrected." };
  if (current.paymentStatus === "recorded" && !input.mode) return { ok: false, error: "Choose a historical category correction or an explicit new category review. No changes saved." };
  if (input.mode === "historical_correction") {
    if (current.status !== "approved" || current.paymentStatus !== "recorded" || !current.approvedAt || !Number.isFinite(current.approvedAt.getTime())) {
      return { ok: false, error: "Historical category correction requires an existing approved, Recorded membership with its original approval date. Use Historical Reactivation if needed." };
    }
    if (input.confirmedHistoricalCategory !== true || (input.historicalReference || "").trim().length < 5) {
      return { ok: false, error: "Confirm that the original register establishes this exact category was already paid and supply its reference." };
    }
    if (hasFinancialConflict) return { ok: false, error: "Linked financial evidence requires Finance reconciliation. No changes saved." };
    // Do not write payment, approval, dates, consent or any financial rows.
    return { ok: true, preservedHistorical: true, data: { membershipType: input.type } };
  }
  // Genuine new category/fee review: do not mark it as historically paid.
  return { ok: true, preservedHistorical: false, data: { membershipType: input.type, status: "pending", paymentStatus: "pending", showOnWeb: false, showOnPortal: false } };
}
