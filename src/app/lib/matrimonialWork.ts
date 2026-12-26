// GOV-02/03/09: one set of rules for the candidate form and the office form. Pure functions, unit-tested.
export type ExtraFields = { designation: string; businessName: string; businessNature: string; degree: string; homeDistrict: string; children: string; partnerWork: string };
export const blankExtra = (): ExtraFields => ({ designation: "", businessName: "", businessNature: "", degree: "", homeDistrict: "", children: "", partnerWork: "" });
const word = (v: unknown) => typeof v === "string" ? v : "";

/** Which questions belong to this kind of work: a business, a job, or none. */
export function workKind(employmentType: string): "business" | "job" | "none" {
  if (/business|self.?employed/i.test(employmentType)) return "business";
  return !employmentType.trim() || /not currently|not working|student|homemaker|retired/i.test(employmentType) ? "none" : "job";
}
export const wasMarried = (maritalStatus: string) => Boolean(maritalStatus) && maritalStatus !== "Never Married";

export function extraFrom(profileData: any, preferenceData: any): ExtraFields {
  const d = profileData || {}, w = d.work || {};
  return { designation: word(w.designation), businessName: word(w.businessName), businessNature: word(w.businessNature), degree: word(d.degree), homeDistrict: word(d.homeDistrict), children: word(d.children), partnerWork: word(preferenceData?.partnerWork) };
}
/** Only the answers that are on the screen are saved. A hidden old answer is cleared. */
export function extraProfileData(f: ExtraFields & { employmentType: string; maritalStatus: string }) {
  const kind = workKind(f.employmentType), t = (v: string) => (v || "").trim().slice(0, 120);
  return {
    degree: t(f.degree), homeDistrict: t(f.homeDistrict), children: wasMarried(f.maritalStatus) ? t(f.children) : "",
    work: kind === "none" ? {} : { designation: t(f.designation), businessName: t(f.businessName), ...(kind === "business" ? { businessNature: t(f.businessNature) } : {}) },
  };
}

const CURRENCIES: Record<string, string> = { Pakistan: "PKR", "United Arab Emirates": "AED", "Saudi Arabia": "SAR", Qatar: "QAR", Oman: "OMR", Bahrain: "BHD", Kuwait: "KWD", "United Kingdom": "GBP", "United States": "USD", "United States of America": "USD", Canada: "CAD", Australia: "AUD", Germany: "EUR", France: "EUR", Italy: "EUR", Spain: "EUR", Netherlands: "EUR" };
export const CURRENCY_OPTIONS = ["PKR", "AED", "SAR", "QAR", "OMR", "BHD", "KWD", "GBP", "USD", "CAD", "AUD", "EUR"];
/** Income abroad without its own currency in the list is written in US dollars. */
export const currencyFor = (country: string) => CURRENCIES[country] || (country ? "USD" : "PKR");

export type PrefLayer = { primary: string; secondary: string; acceptable: string; importance: string };
/** Older files have first, second and third choices. The form now shows one list. */
export const mergedChoices = (v: PrefLayer) => [...new Set([v.primary, v.secondary, v.acceptable].join(",").split(",").map(x => x.trim()).filter(Boolean))].join(", ");
export const oneChoiceList = (v: PrefLayer, value: string): PrefLayer => ({ ...v, primary: value, secondary: "", acceptable: "" });
export const faisalabadFirst = (cities: readonly string[]) => cities.includes("Faisalabad") ? ["Faisalabad", ...cities.filter(c => c !== "Faisalabad")] : [...cities];
