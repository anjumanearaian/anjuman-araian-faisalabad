// GOV-03/09. Existing content photos remain public. Private uploads use StoredFile only.
import prisma from "./prisma";
import { mayOpenDocument, type Access } from "./officeAreas";

const managers = ["super_admin", "admin", "welfare_manager"];
const finance = ["super_admin", "admin", "finance_secretary", "assistant_finance_secretary"];
const identity = new Set(["member-cnicFrontUrl", "member-cnicBackUrl", "member-additional-document"]);
type Actor = { role: string; id: string; access?: Access | null };

export function privateDocument(storedCategory: string) {
  const [category] = storedCategory.split(":");
  return identity.has(category) || category === "member-paymentProofUrl" ||
    category === "business-payment-proof" || category.startsWith("finance-");
}

export function mayUpload(category: string, actor: Actor) {
  if (category.startsWith("finance-")) return finance.includes(actor.role);
  return managers.includes(actor.role) || ["member", "applicant"].includes(actor.role);
}

// Bind private applicant uploads to the authenticated account, never to a URL
// supplied later in an editable profile. Admin uploads remain staff-only.
async function accountId(actor: Actor) {
  if (actor.role === "applicant") return actor.id;
  if (actor.role !== "member") return null;
  const member = await prisma.member.findUnique({ where: { id: actor.id }, select: { authUserId: true } });
  return member?.authUserId || actor.id;
}

export async function storageCategory(category: string, actor?: Actor) {
  if (!privateDocument(category) || !actor) return category;
  const owner = await accountId(actor);
  return owner ? category + ":" + owner : category;
}

export async function mayRead(storedCategory: string, actor: Actor) {
  const [category, owner] = storedCategory.split(":");
  if (!mayOpenDocument(actor.access, category)) return false;
  if (category.startsWith("finance-")) return finance.includes(actor.role);
  if (managers.includes(actor.role)) return true;
  if (finance.includes(actor.role)) return category === "member-paymentProofUrl" || category === "business-payment-proof";
  return !!owner && owner === await accountId(actor);
}
