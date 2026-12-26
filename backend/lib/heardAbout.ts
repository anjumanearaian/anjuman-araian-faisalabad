// GOV-03/09/14: "How did you hear about the Anjuman?" One list for every form and for the report. Only totals are kept, except on a member's own record.
export const HEARD_OPTIONS: Array<{ key: string; en: string; ur: string }> = [
  { key: "Facebook", en: "Facebook", ur: "فیس بک" },
  { key: "YouTube", en: "YouTube", ur: "یوٹیوب" },
  { key: "Instagram", en: "Instagram", ur: "انسٹاگرام" },
  { key: "TikTok", en: "TikTok", ur: "ٹک ٹاک" },
  { key: "WhatsApp", en: "WhatsApp", ur: "واٹس ایپ" },
  { key: "Google", en: "Google search", ur: "گوگل" },
  { key: "Friend or relative", en: "A friend or relative told me", ur: "دوست یا رشتہ دار نے بتایا" },
  { key: "Anjuman member", en: "An Anjuman member or the office", ur: "انجمن کے ممبر یا دفتر سے" },
  { key: "Event or poster", en: "An event, poster or newspaper", ur: "تقریب، پوسٹر یا اخبار" },
  { key: "Came directly", en: "I came by myself", ur: "خود آیا / آئی" },
  { key: "Other", en: "Other", ur: "کوئی اور" },
];
export const NO_ANSWER = "Not answered";
export const HEARD_HEADER = "x-heard-about";
const FORMS: Array<[RegExp, string]> = [
  [/^members\/register$/, "Membership"], [/^matrimonial\/submit$/, "Matrimonial"], [/^businesses\/submit$/, "Business"], [/^service-listings$/, "Services"], [/^messages$/, "Contact"],
];
/** Which form a request belongs to. A changed file or a password request is not a new person, so it is not counted. */
export function heardForm(method: string, path: string, body?: any): string | null {
  if (method.toUpperCase() !== "POST") return null;
  const p = path.split("?")[0].replace(/^\/+(api\/+)?|\/+$/g, "").replace(/^__proxy__(.*)$/, (_, rest: string) => rest.replace(/__/g, "/"));
  const form = FORMS.find(([test]) => test.test(p))?.[1] || null;
  if (form === "Matrimonial" && body?.profileId) return null;
  if (form === "Contact" && body?.type && body.type !== "contact") return null;
  return form;
}
export const heardAnswer = (value: unknown) => HEARD_OPTIONS.find((o) => o.key === String(value || ""))?.key || NO_ANSWER;
