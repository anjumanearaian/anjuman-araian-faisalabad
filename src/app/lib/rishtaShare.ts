// AEA-MAT-03 / GOV-03/09. Share helpers for the basic rishta card. Only server-approved safe text and
// the public card link are shared; never names, phone numbers, addresses, CNIC or photos.
export type BasicCard = {
  profileCode: string; gender: "male" | "female"; age?: string; city?: string; country?: string; education?: string; profession?: string;
  maritalStatus?: string; heightCm?: number; weightKg?: number; preferredCity?: string; familySetup?: string; verified: boolean; memberFile?: boolean; photo?: "none" | "after_agreement" | "hidden"; verification?: { en: string; ur: string; scope: string } | null; preferredAge?: string; preferredEducation?: string; preferredProfession?: string; url: string;
};
export const PHOTO_NOTE = { none: { en: "Photo: not added yet", ur: "تصویر: ابھی نہیں لگائی گئی" }, after_agreement: { en: "Photo: shown when both families agree", ur: "تصویر: دونوں خاندان راضی ہوں تو دکھائی جائے گی" }, hidden: { en: "Photo: the family does not want to show it", ur: "تصویر: خاندان دکھانا نہیں چاہتا" } } as const;
export function cardText(c: BasicCard, lang: "ur" | "en" = "ur") {
  const ur = lang === "ur";
  const rows: [string, string | number | undefined][] = ur
    ? [["جنس", c.gender === "female" ? "لڑکی" : "لڑکا"], ["عمر", c.age && c.age + " سال"], ["قد", c.heightCm && c.heightCm + " سینٹی میٹر"], ["وزن", c.weightKg && c.weightKg + " کلوگرام"], ["تعلیم", c.education], ["پیشہ", c.profession], ["شہر", [c.city, c.country].filter(Boolean).join("، ")], ["ازدواجی حیثیت", c.maritalStatus], ["خاندان", c.familySetup], ["مطلوبہ عمر", c.preferredAge], ["مطلوبہ تعلیم", c.preferredEducation], ["مطلوبہ پیشہ", c.preferredProfession], ["مطلوبہ شہر", c.preferredCity]]
    : [["Gender", c.gender === "female" ? "Girl" : "Boy"], ["Age", c.age && c.age + " years"], ["Height", c.heightCm && c.heightCm + " cm"], ["Weight", c.weightKg && c.weightKg + " kg"], ["Education", c.education], ["Profession", c.profession], ["City", [c.city, c.country].filter(Boolean).join(", ")], ["Marital status", c.maritalStatus], ["Family", c.familySetup], ["Preferred age", c.preferredAge], ["Preferred education", c.preferredEducation], ["Preferred profession", c.preferredProfession], ["Preferred city", c.preferredCity]];
  return [
    ur ? "🌙 انجمن آرائیاں فیصل آباد | رشتہ درکار ہے" : "🌙 Anjuman-e-Araian Faisalabad | Rishta",
    (ur ? "پروفائل نمبر: " : "Profile code: ") + c.profileCode,
    ...(c.verification ? ["✅ " + (ur ? c.verification.ur : c.verification.en)] : [c.memberFile ? (ur ? "👤 انجمن کے ممبر کی بھیجی ہوئی فائل" : "👤 Sent by an Anjuman member") : ur ? "⏳ ابھی تصدیق نہیں ہوئی" : "⏳ Not verified yet"]),
    ...rows.filter(([, v]) => v !== undefined && v !== "" && v !== null).map(([k, v]) => `▪️ ${k}: ${v}`),
    ...(c.photo ? ["🖼️ " + PHOTO_NOTE[c.photo][lang]] : []),
    ur ? "🔒 نام، تصویر اور رابطہ نمبر دونوں طرف کی رضامندی کے بعد ہی دیا جاتا ہے۔" : "🔒 Name, photo and contact are shared only after both sides agree.",
    (ur ? "دلچسپی کے لیے: " : "To show interest: ") + c.url,
  ].join("\n");
}
export const whatsappLink = (text: string) => "https://wa.me/?text=" + encodeURIComponent(text);
export const facebookLink = (url: string) => "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
