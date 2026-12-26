// GOV-01/03/09: which parts of a member record are fixed once the office has decided on the application.
export const DOCUMENT_FIELDS = ["photoUrl", "cnicFrontUrl", "cnicBackUrl"] as const;
export const REQUEST_FIELDS = [...DOCUMENT_FIELDS, "fullName", "fatherName", "cnic", "dob"] as const;
export type RequestField = (typeof REQUEST_FIELDS)[number];
export const FIELD_LABELS: Record<RequestField, string> = {
  photoUrl: "Passport size photo", cnicFrontUrl: "CNIC front", cnicBackUrl: "CNIC back", fullName: "Full name", fatherName: "Father's name", cnic: "CNIC number", dob: "Date of birth",
};
/** Applications still being prepared or corrected stay open; every other status is a decided record. */
export const recordIsOpen = (status: string) => ["pending", "rejected"].includes(status);

export function validChange(field: RequestField, value: string): string | null {
  if ((DOCUMENT_FIELDS as readonly string[]).includes(field)) return /^(\/api\/files\/[0-9a-f-]{36}|https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\/\S+)$/i.test(value) ? null : "Upload the new file first.";
  if (field === "cnic") return /^\d{5}-\d{7}-\d$/.test(value) ? null : "Write the CNIC as 12345-1234567-1.";
  if (field === "dob") {
    const date = new Date(value + "T00:00:00Z");
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCFullYear() >= 1900 && date.getTime() < Date.now() ? null : "Enter a valid date of birth.";
  }
  return value.length >= 2 && value.length <= 100 ? null : "Enter the correct name.";
}

/** After a decision members may add supporting documents, never drop or swap the ones already on record. */
export function keepsExistingDocuments(before: string[], after: unknown) {
  return Array.isArray(after) && after.length <= Math.max(20, before.length) && before.every((url) => after.includes(url));
}
