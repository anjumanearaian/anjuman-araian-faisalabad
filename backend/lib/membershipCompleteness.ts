// GOV-01/03/04/09: private completeness checks, never a public data projection.
// Payment clearance uses the existing approval contract. AEA-068: an approved historical
// membership basis (Super Admin review, never a payment value) satisfies membership verification.
import { membershipVerified } from "./historicalMembershipPolicy";
export type MembershipBasics = {
  fullName?: unknown; address?: unknown; phone?: unknown; email?: unknown;
  cnic?: unknown; dob?: unknown; cnicFrontUrl?: unknown; cnicBackUrl?: unknown;
  paymentStatus?: unknown; membershipBasis?: unknown;
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
// The office stores name@anjuman.local when a member has no email. It is a filler, not a contact.
export function contactableEmail(value: unknown): boolean {
  const email = text(value);
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) && !/\.local$/i.test(email);
}
export function missingMembershipFields(member: MembershipBasics): string[] {
  const missing: string[] = [];
  if (text(member.fullName).length < 2) missing.push("Full name");
  if (text(member.address).length < 5) missing.push("Residential address");
  if (!/^\+?[0-9\s-]{10,20}$/.test(text(member.phone))) missing.push("Phone number");
  if (!contactableEmail(member.email)) missing.push("Email address");
  if (!/^\d{5}-?\d{7}-?\d$/.test(text(member.cnic))) missing.push("CNIC number");
  if (!text(member.cnicFrontUrl) || !text(member.cnicBackUrl)) missing.push("CNIC documents");
  const match = text(member.dob).match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2])-1, Number(match[3]))) : null;
  if (!match || !date || Number(match[1]) < 1900 || date.getUTCFullYear() !== Number(match[1]) ||
      date.getUTCMonth()+1 !== Number(match[2]) || date.getUTCDate() !== Number(match[3]) || date > new Date())
    missing.push("Date of birth");
  if (!membershipVerified(member)) missing.push("Membership payment verification");
  return missing;
}
