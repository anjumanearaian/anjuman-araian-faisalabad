// AEA-MAT-03 / GOV-03/09. Share helpers for the basic rishta card. Only server-approved safe text and
// the public card link are shared; never names, phone numbers, addresses, CNIC or photos.
export type BasicCard = {
  profileCode: string; gender: "male" | "female"; age?: string; city?: string; country?: string; education?: string; profession?: string;
  maritalStatus?: string; heightCm?: number; familySetup?: string; verified: boolean; verification?: { en: string; ur: string; scope: string } | null; preferredAge?: string; preferredEducation?: string; preferredProfession?: string; url: string;
};
export function cardText(c: BasicCard, lang: "ur" | "en" = "ur") {
  const ur = lang === "ur";
  const rows: [string, string | number | undefined][] = ur
    ? [["جنس", c.gender === "female" ? "لڑکی" : "لڑکا"], ["عمر", c.age && c.age + " سال"], ["قد", c.heightCm && c.heightCm + " سینٹی میٹر"], ["تعلیم", c.education], ["پیشہ", c.profession], ["شہر", [c.city, c.country].filter(Boolean).join("، ")], ["ازدواجی حیثیت", c.maritalStatus], ["خاندان", c.familySetup], ["مطلوبہ عمر", c.preferredAge], ["مطلوبہ تعلیم", c.preferredEducation], ["مطلوبہ پیشہ", c.preferredProfession]]
    : [["Gender", c.gender === "female" ? "Girl" : "Boy"], ["Age", c.age && c.age + " years"], ["Height", c.heightCm && c.heightCm + " cm"], ["Education", c.education], ["Profession", c.profession], ["City", [c.city, c.country].filter(Boolean).join(", ")], ["Marital status", c.maritalStatus], ["Family", c.familySetup], ["Preferred age", c.preferredAge], ["Preferred education", c.preferredEducation], ["Preferred profession", c.preferredProfession]];
  return [
    ur ? "🌙 انجمن آرائیاں فیصل آباد | رشتہ درکار ہے" : "🌙 Anjuman-e-Araian Faisalabad | Rishta",
    (ur ? "پروفائل نمبر: " : "Profile code: ") + c.profileCode,
    ...(c.verification ? ["✅ " + (ur ? c.verification.ur : c.verification.en)] : []),
    ...rows.filter(([, v]) => v !== undefined && v !== "" && v !== null).map(([k, v]) => `▪️ ${k}: ${v}`),
    ur ? "🔒 نام، تصویر اور رابطہ نمبر دونوں طرف کی رضامندی کے بعد ہی دیا جاتا ہے۔" : "🔒 Name, photo and contact are shared only after both sides agree.",
    (ur ? "دلچسپی کے لیے: " : "To show interest: ") + c.url,
  ].join("\n");
}
export const whatsappLink = (text: string) => "https://wa.me/?text=" + encodeURIComponent(text);
export const facebookLink = (url: string) => "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
