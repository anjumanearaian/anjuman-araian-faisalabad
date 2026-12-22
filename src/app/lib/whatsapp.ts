// GOV-02/03: one place for WhatsApp numbers and links. A click-to-chat link opens a chat with the
// text ready; WhatsApp never lets a link press Send or attach a file.

/** The office number already used as the site default when settings are not loaded. */
export const OFFICE_WHATSAPP = "923008655522";

/** International digits for WhatsApp, or null when the saved number cannot be a WhatsApp number. */
export function whatsappNumber(raw: unknown): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (/^920?3\d{9}$/.test(d)) return "92" + d.slice(-10);
  if (/^0?3\d{9}$/.test(d)) return "92" + d.slice(-10);
  // Other countries need their country code; 92 followed by anything else is a landline or a typing mistake.
  return /^[1-9]\d{9,14}$/.test(d) && !d.startsWith("92") && (d.length > 10 || /^\s*(\+|00)/.test(String(raw))) ? d : null;
}

const query = (phone: string, text: string) => "phone=" + phone + (text ? "&text=" + encodeURIComponent(text) : "");
/** Opens the installed WhatsApp program directly (Windows, Mac), without the api.whatsapp.com page. */
export const whatsappAppUrl = (phone: string, text = "") => "whatsapp://send?" + query(phone, text);
/** Opens the chat directly in WhatsApp Web, without the api.whatsapp.com page. */
export const whatsappWebUrl = (phone: string, text = "") => "https://web.whatsapp.com/send?" + query(phone, text);
/** Best on phones, where it opens the app at once. */
export const whatsappUniversalUrl = (phone: string, text = "") => "https://wa.me/" + phone + (text ? "?text=" + encodeURIComponent(text) : "");

/** wa.me link for a saved number, or null when the number is unusable. */
export function whatsappLinkFor(raw: unknown, text = ""): string | null {
  const phone = whatsappNumber(raw);
  return phone ? whatsappUniversalUrl(phone, text) : null;
}

/** Reads number and text back from a wa.me link made by the server. */
export function readWhatsappUrl(url: string): { phone: string; text: string } {
  const u = new URL(url);
  return { phone: u.pathname.replace(/\D/g, ""), text: u.searchParams.get("text") || "" };
}

export const isPhoneDevice = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export type MemberMessageInput = {
  fullName: string; memberNo?: string | null; status: string; paymentStatus?: string | null;
  membershipBasis?: string | null; category: string; feePkr?: number | null; receiptNo?: string | null;
};
const SITE = "https://anjumanearaian.org";
const SIGN = "\n\n— Anjuman-e-Araian Faisalabad";
/** A fee is asked for only when a standard membership really has an unpaid fee; never from historical members. */
export const feeIsDue = (m: Pick<MemberMessageInput, "membershipBasis" | "paymentStatus" | "status">) =>
  m.membershipBasis !== "historical" && ["pending", "expired"].includes(m.status) && ["", "pending", "rejected"].includes(String(m.paymentStatus || ""));

export function memberStatusMessage(m: MemberMessageInput): string {
  const head = `Assalam-o-Alaikum ${m.fullName},\n\n`;
  const facts = `Registration No: ${m.memberNo || "—"}\nMembership: ${m.category}`;
  if (m.status === "approved") return `${head}Your Anjuman-e-Araian Faisalabad membership is approved.\n\n${facts}${m.receiptNo ? `\nReceipt No: ${m.receiptNo}` : ""}\n\nYou can sign in to your member portal here: ${SITE}/member/portal${SIGN}`;
  if (m.status === "pending") return `${head}We have received your Anjuman-e-Araian Faisalabad membership application. It is under review.\n\n${facts}\n\nWe will inform you when the review is complete.${SIGN}`;
  return `${head}This message is about your Anjuman-e-Araian Faisalabad membership record.\n\n${facts}\nStatus: ${m.status}\n\nPlease reply here or contact the office if you need help.${SIGN}`;
}

export function memberFeeMessage(m: MemberMessageInput): string {
  return `Assalam-o-Alaikum ${m.fullName},\n\nYour Anjuman-e-Araian Faisalabad membership fee is due.\n\nRegistration No: ${m.memberNo || "—"}\nMembership: ${m.category}${m.feePkr ? `\nFee: PKR ${m.feePkr.toLocaleString("en-PK")}` : ""}\n\nPlease pay using an official account shown on our website and upload the payment proof in your member portal: ${SITE}/member/portal\n\nThis is a fee notice, not a receipt. The receipt is issued after Finance verifies the payment.${SIGN}`;
}
