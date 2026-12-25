// GOV-02/09: one plain sentence about a file for its own family. A member's file needs no approval; other files wait for the office.
type File = { status?: string; showOnPortal?: boolean; verificationStatus?: string; photoUrl?: string | null; profileData?: any };
export function fileStatusText(p: File): string {
  if (p.status === "rejected") return "The office did not accept this file. Please contact the office. · دفتر نے یہ فائل قبول نہیں کی۔";
  const member = p.profileData?.noApproval?.kind === "member", checked = ["identity_checked", "committee_verified"].includes(p.verificationStatus || "");
  if (p.status === "approved" && p.showOnPortal) return member && !checked
    ? "Your file is open now. You are a member, so it needs no approval. Name, photo and number stay private. · آپ ممبر ہیں، اس لیے فائل منظوری کے بغیر کھل گئی ہے۔ نام، تصویر اور نمبر نجی ہیں۔"
    : "The office approved your file and it is open now. Name, photo and number stay private. · دفتر نے فائل منظور کر دی ہے اور یہ کھلی ہے۔";
  if (p.status === "approved") return "Your file is approved, but hidden now. · فائل منظور ہے مگر ابھی چھپی ہوئی ہے۔";
  const missing = !p.photoUrl || !p.profileData?.cnicFrontUrl || !p.profileData?.cnicBackUrl;
  return `Your file waits for the approval of the office. Until then nobody else can see it. ${missing ? "Please press Edit Profile and add a photo and both sides of the CNIC. · فائل دفتر کی منظوری کے انتظار میں ہے۔ تصویر اور شناختی کارڈ کی دونوں طرف لگائیں۔" : "· فائل دفتر کی منظوری کے انتظار میں ہے۔"}`;
}
