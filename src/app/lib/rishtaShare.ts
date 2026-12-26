// AEA-MAT-03 / GOV-03/09. Share helpers for the basic rishta card. Only server-approved safe text and
// the public card link are shared; never names, phone numbers, addresses, CNIC or photos.
export type BasicCard = {
  profileCode: string; gender: "male" | "female"; age?: string; city?: string; country?: string; education?: string; profession?: string;
  maritalStatus?: string; heightCm?: number; preferredCity?: string; familySetup?: string; verified: boolean; memberFile?: boolean; photo?: "none" | "after_agreement" | "hidden"; verification?: { en: string; ur: string; scope: string } | null; preferredAge?: string; preferredEducation?: string; preferredProfession?: string; url: string;
};
export { PHOTO_NOTE, heightText, rishtaRows, rishtaText as cardText } from "../../../backend/lib/rishtaText";
export const whatsappLink = (text: string) => "https://wa.me/?text=" + encodeURIComponent(text);
export const facebookLink = (url: string) => "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
