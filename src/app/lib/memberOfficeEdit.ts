// GOV-01/03/04/14/15: routine office edits must not replay untouched legacy fields.
type Fields = Record<string, unknown>;
const mandatory = ["fullName", "fatherName", "cnic", "phone"] as const;
export function missingOfficeFields(form: Fields, baseline?: Fields): string[] {
  return mandatory.filter(key => (!baseline || changed(baseline, form, key)) &&
    !String(form[key] ?? "").trim());
}
function changed(baseline: Fields, form: Fields, key: string): boolean {
  return JSON.stringify(baseline[key]) !== JSON.stringify(form[key]);
}
const dependencies: Record<string, string[]> = {
  district: ["city", "province", "country", "district"],
  education: ["education", "educationDetail"],
  occupation: ["occupation", "occupationDetail"],
  referralStatus: ["referrerMemberId", "referralStatus"],
  familyInfo: ["familyInfo", "children"],
};
export function officeProfilePatch(baseline: Fields, form: Fields, normalized: Fields, profileOnly = false): Fields {
  return Object.fromEntries(Object.entries(normalized).filter(([key]) =>
    !["status", "educationDetail", "occupationDetail"].includes(key) &&
    (!profileOnly || !["paymentStatus", "paymentProofUrl", "membershipType"].includes(key)) && (dependencies[key] || [key]).some(k => changed(baseline, form, k))));
}
export type OfficeMemberView = "members" | "archived" | "matches" | "notifications" | "historical" | "historical-members" | "executive-dues" | "data-health";
export function officeMemberView(tab: string | null, superAdmin: boolean): OfficeMemberView {
  if (tab === "matches" || tab === "notifications") return tab;
  if (superAdmin && (tab === "archived" || tab === "historical" || tab === "historical-members" || tab === "executive-dues" || tab === "data-health")) return tab;
  return "members";
}

// Verify the contact values actually read from the refreshed canonical registry.
export function officeContactReadback(record: Fields | undefined, patch: Fields): boolean {
  if (!record) return false;
  return ["email", "phone", "whatsapp", "address"].every(key => {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) return true;
    const clean = (value: unknown) => key === "email"
      ? String(value ?? "").trim().toLowerCase() : String(value ?? "").trim();
    return clean(record[key]) === clean(patch[key]);
  });
}

// Existing receipt verification and bulk eligibility remain independent of profile access.
export function historicalBatchEligible(row: { status?: string; paymentStatus: string; hasProof: boolean; hasOnlinePayment: boolean }): boolean {
  return row.status === "approved" && row.paymentStatus === "pending" && !row.hasProof && !row.hasOnlinePayment;
}
export function officePaymentChanges(baseline: Fields, form: Fields): boolean {
  return ["status", "paymentStatus", "paymentProofUrl"].some(key => changed(baseline, form, key));
}
