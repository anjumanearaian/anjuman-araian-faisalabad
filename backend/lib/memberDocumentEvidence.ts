// GOV-03/09/11: document provenance is read from the protected registry and audit trail.
// Never synthesize an old receipt, payment date, approval actor or audit event.
export type DocumentEvent = { id: string; actorName: string | null; actorRole: string | null; reason: string | null; createdAt: string };
export type MemberDocumentEvidence = {
  status: string; paymentStatus: string; updatedAt: Date | string;
  historical: DocumentEvent | null; approval: DocumentEvent | null; restrictedDetails?: boolean;
};
export function documentClassification(e: MemberDocumentEvidence) {
  if (e.paymentStatus !== "recorded") return "Current membership record";
  return "Existing member - historical membership payment recorded; not a new enrollment. No new receipt or revenue.";
}
export function historicalDocumentRows(e: MemberDocumentEvidence): Array<[string, unknown]> {
  const rows: Array<[string, unknown]> = [["Membership record", documentClassification(e)]];
  if (e.paymentStatus === "recorded") {
    rows.push(["Historical audit reference", e.historical?.id || "Legacy status; individual confirmation not on file"]);
    if (e.historical) rows.push(["Historical confirmation date", e.historical.createdAt]);
  }
  if (e.status === "approved") {
    rows.push(["Approval audit reference", e.approval?.id || "Individual approval audit event not on file"]);
    if (e.approval) rows.push(["Approval date (audit)", e.approval.createdAt]);
  }
  return rows;
}
