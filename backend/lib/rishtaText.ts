// GOV-03/06/09: the one text for WhatsApp, Facebook, mails and the office. Used by the server and by the website, so all say the same.
// The Anjuman does not look for a match itself: the text says that a profile is on its platform.
// Plain signs only. WhatsApp on a computer turns colour emojis from a link into broken signs.
type Lang = "ur" | "en";
type Card = { profileCode: string; gender: string; age?: string; heightCm?: number; education?: string; profession?: string; city?: string; country?: string; maritalStatus?: string; familySetup?: string; preferredAge?: string; preferredEducation?: string; preferredProfession?: string; preferredCity?: string; photo?: "none" | "after_agreement" | "hidden"; memberFile?: boolean; url: string };
export const PHOTO_NOTE = { none: { en: "Photo: not added yet", ur: "تصویر: ابھی نہیں لگائی گئی" }, after_agreement: { en: "Photo: shown when both families agree", ur: "تصویر: دونوں خاندان راضی ہوں تو دکھائی جائے گی" }, hidden: { en: "Photo: the family does not want to show it", ur: "تصویر: خاندان دکھانا نہیں چاہتا" } } as const;
export const heightText = (cm: number, lang: Lang = "en") => { const n = Math.round(cm / 2.54), ft = Math.floor(n / 12), i = n % 12; return lang === "ur" ? `${ft} فٹ${i ? ` ${i} انچ` : ""}` : `${ft} ft ${i} in`; };
const UR: Record<string, string> = { "Never Married": "غیر شادی شدہ", Divorced: "طلاق یافتہ", Widowed: "بیوہ / رنڈوا", Separated: "علیحدگی", "Joint Family": "مشترکہ خاندان", "Nuclear Family": "الگ خاندان", "Any area": "کوئی بھی علاقہ", "All Pakistan": "پورا پاکستان", "All Punjab": "پورا پنجاب", Overseas: "بیرونِ ملک" };
const say = (v: string | undefined, lang: Lang) => v && lang === "ur" ? UR[v] || v : v;
export const rishtaRows = (c: Card, lang: Lang): { about: [string, string][]; wants: [string, string][] } => {
  const ur = lang === "ur", keep = (rows: [string, string | undefined | false][]) => rows.filter((r): r is [string, string] => Boolean(r[1]));
  return {
    about: keep([[ur ? "عمر" : "Age", c.age && (ur ? `${c.age} سال` : `${c.age} years`)], [ur ? "قد" : "Height", Boolean(c.heightCm) && heightText(c.heightCm!, lang)], [ur ? "تعلیم" : "Education", c.education], [ur ? "کام" : "Work", c.profession], [ur ? "شہر" : "City", [c.city, c.country].filter(Boolean).join(ur ? "، " : ", ")], [ur ? "ازدواجی حیثیت" : "Marital status", say(c.maritalStatus, lang)], [ur ? "خاندان" : "Family", say(c.familySetup, lang)]]),
    wants: keep([[ur ? "عمر" : "Age", c.preferredAge], [ur ? "علاقہ" : "Area", say(c.preferredCity, lang)], [ur ? "تعلیم" : "Education", c.preferredEducation], [ur ? "کام" : "Work", c.preferredProfession]]),
  };
};
export function rishtaText(c: Card, lang: Lang = "ur") {
  const ur = lang === "ur", girl = c.gender === "female", { about, wants } = rishtaRows(c, lang), line = ([k, v]: [string, string]) => `• ${k}: ${v}`;
  return [
    ur ? `*انجمن آرائیاں فیصل آباد کے پلیٹ فارم پر ${girl ? "ایک لڑکی" : "ایک لڑکے"} کے رشتے کی پروفائل موجود ہے*` : `*A ${girl ? "girl's" : "boy's"} rishta profile is available on the platform of Anjuman-e-Araian Faisalabad*`,
    (ur ? "پروفائل نمبر: " : "Profile code: ") + c.profileCode,
    "",
    ...about.map(line),
    ...(wants.length ? ["", ur ? "*کیسا رشتہ چاہیے*" : "*Looking for*", ...wants.map(line)] : []),
    "",
    ur ? "نام، تصویر اور فون نمبر دونوں خاندانوں کی رضامندی کے بعد ملتے ہیں۔" : "Name, photo and phone number are given after both families agree.",
    ur ? "پروفائل دیکھیں اور درخواست بھیجیں:" : "See the profile and send a request:",
    c.url,
  ].join("\n");
}
