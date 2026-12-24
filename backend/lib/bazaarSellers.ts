// GOV-03/04/05/09: people who sell in the Araian Bazaar without a listed company. Approved members list free for some days;
// everyone else pays for a period, which starts by itself when Finance approves the payment and ends by itself.
import prisma from "./prisma";
import { currentBusinessRecord } from "./membershipFeeSchedule";
import { BAZAAR_HEAD, type BazaarTerms } from "./membershipFees";
import { karachiToday } from "./matrimonialBaselinePolicy";
import { own, shopMessages } from "./businessShop";
import type { SellerDetails, SellerStanding, SellerView, ShopAccount } from "./shopTypes";

export type SellerRow = SellerDetails & { id: string; memberId: string | null; email: string | null; endsOn: Date | null; blocked: boolean; /** Approved and not archived today. */ member: boolean };
export type Who = { memberId: string | null; memberNo: string | null; email: string | null };
const day = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const problem = (message: string, status = 409) => Object.assign(new Error(message), { status });

/** What this seller may do today. Someone who has not paid yet can still prepare the items. */
export function sellerStanding(s: SellerRow, t: BazaarTerms): SellerStanding & { allowed: number } {
  const paidUntil = day(s.endsOn), paid = Boolean(paidUntil && paidUntil >= karachiToday()), free = s.member && !t.memberAmount && !paid;
  return { free, open: !s.blocked && (paid || free), paidUntil, blocked: s.blocked, days: t.memberDays, allowed: free ? t.memberItems : paid && s.member && !t.memberAmount ? Math.max(t.items, t.memberItems) : t.items };
}
const read = (db: any, id: string): Promise<SellerRow[]> => db.$queryRaw`SELECT s.*, (m.id IS NOT NULL) AS member FROM "BazaarSeller" s LEFT JOIN "Member" m ON m.id = s."memberId" AND m.status = 'approved' AND NOT COALESCE(m."isArchived", false) WHERE s.id = ${id}`;
/** The seller account of the signed-in person. An account made before joining is connected to the membership here. */
export async function sellerOf(who: Who, db: any = prisma): Promise<SellerRow | null> {
  const [hit]: Array<{ id: string; memberId: string | null }> = await db.$queryRaw`SELECT id, "memberId" FROM "BazaarSeller" WHERE "memberId" = ${who.memberId} OR lower(email) = ${who.email} ORDER BY ("memberId" IS NOT NULL AND "memberId" = ${who.memberId}) DESC LIMIT 1`;
  if (!hit) return null;
  if (!hit.memberId && who.memberId) await db.$executeRaw`UPDATE "BazaarSeller" SET "memberId" = ${who.memberId}, "updatedAt" = now() WHERE id = ${hit.id}`;
  return (await read(db, hit.id))[0] || null;
}
const memberRow = async (who: Who) => (who.memberId ? (await prisma.$queryRaw<any[]>`SELECT "fullName", phone, whatsapp, city, email, (status = 'approved') AS ok FROM "Member" WHERE id = ${who.memberId}`)[0] : null);

export async function saveSeller(tx: any, who: Who, v: SellerDetails): Promise<{ before: SellerRow | null; after: SellerRow }> {
  const before = await sellerOf(who, tx);
  if (before) await tx.$executeRaw`UPDATE "BazaarSeller" SET name = ${v.name}, phone = ${v.phone}, whatsapp = ${v.whatsapp}, city = ${v.city}, "updatedAt" = now() WHERE id = ${before.id}`;
  // The two unique keys make a second press return the same account instead of a second one.
  else await tx.$executeRaw`INSERT INTO "BazaarSeller" ("memberId", email, name, phone, whatsapp, city) VALUES (${who.memberId}, ${who.email}, ${v.name}, ${v.phone}, ${v.whatsapp}, ${v.city}) ON CONFLICT DO NOTHING`;
  return { before, after: (await sellerOf(who, tx))! };
}
export async function sellerAccount(s: SellerRow, terms: BazaarTerms, withMessages: boolean): Promise<ShopAccount> {
  const { allowed, ...standing } = sellerStanding(s, terms), items = (await prisma.$queryRaw<any[]>`SELECT * FROM "ShopItem" WHERE "sellerId" = ${s.id} AND status <> 'removed' ORDER BY "createdAt" DESC`).map(own), today = karachiToday();
  const none = { page: 0, call: 0, whatsapp: 0, website: 0 };
  return { id: s.id, name: s.name, slug: "", status: "approved", packageName: "Araian Bazaar", whatsapp: s.whatsapp || s.phone, reach: { month: none, year: none }, couponOpens: 0, itemsAllowed: allowed, itemsUsed: items.filter((i) => !i.sold && !(standing.free && i.status === "approved" && (i.endsOn || "") < today)).length,
    startsOn: null, endsOn: standing.paidUntil, items, promotions: [], counts: [], messages: withMessages ? await shopMessages([s.id]) : [], seller: standing };
}
export async function sellerView(who: Who): Promise<SellerView> {
  const [{ bazaar }, seller, m] = await Promise.all([currentBusinessRecord(prisma), sellerOf(who), memberRow(who)]), member = Boolean(m?.ok);
  const [pay] = seller ? await prisma.$queryRaw<any[]>`SELECT status, "reviewNote" AS note FROM "PaymentSubmission" WHERE "sourceType" = 'bazaar' AND "sourceRecordId" = ${seller.id} ORDER BY "createdAt" DESC LIMIT 1` : [];
  const from = seller || { name: m?.fullName || "", phone: m?.phone || "", whatsapp: m?.whatsapp || "", city: m?.city || "" };
  return { member, fee: member ? bazaar.memberAmount : bazaar.amount, details: { name: from.name, phone: from.phone, whatsapp: from.whatsapp, city: from.city }, account: seller ? await sellerAccount(seller, bazaar, true) : null, payment: pay || null };
}

/** A payment slip goes to the same Finance queue as every other payment. The amount comes from the fee record, never from the form. */
export async function paySeller(tx: any, who: Who, v: { proofUrl: string; method: string; sender: string; reference: string }) {
  const found = await sellerOf(who, tx);
  if (!found) throw problem("Save your name and number first.");
  await tx.$queryRaw`SELECT id FROM "BazaarSeller" WHERE id = ${found.id} FOR UPDATE`;
  const { bazaar } = await currentBusinessRecord(tx), amount = found.member ? bazaar.memberAmount : bazaar.amount;
  if (found.blocked) throw problem("The office has closed this bazaar account. Please contact the office.");
  if (!amount) throw problem("Listing is free for approved members. No payment is needed.");
  if ((await tx.$queryRaw`SELECT 1 FROM "PaymentSubmission" WHERE "sourceType" = 'bazaar' AND "sourceRecordId" = ${found.id} AND status = 'pending' LIMIT 1`).length) throw problem("Your payment slip is already with the office. Please wait for the check.");
  await tx.$executeRaw`INSERT INTO "PaymentSubmission" ("sourceType", "sourceRecordId", "sourceKey", "memberId", "payerName", "senderName", "category", "amount", "currency", "paymentMethod", "transactionReference", "proofUrl", "description", "status")
    VALUES ('bazaar', ${found.id}, 'bazaar:' || ${found.id} || ':' || gen_random_uuid()::text, ${found.memberId}, ${found.name}, ${v.sender || found.name}, ${BAZAAR_HEAD}, ${amount}, 'PKR', ${v.method || null}, ${v.reference || null}, ${v.proofUrl}, ${`Araian Bazaar listing for ${bazaar.months} months. ${found.member ? "Member" : "Non-member"} price.`}, 'pending')`;
  return { seller: found, amount };
}
/** Finance approved the payment: the paid period starts today, or after the days that are still left. */
export async function startPaidListing(tx: any, sellerId: string) {
  const { bazaar } = await currentBusinessRecord(tx), today = karachiToday();
  const n = await tx.$executeRaw`UPDATE "BazaarSeller" SET "endsOn" = (GREATEST(${today}::date, COALESCE("endsOn" + 1, ${today}::date)) + make_interval(months => ${bazaar.months}::int) - interval '1 day')::date, "updatedAt" = now() WHERE id = ${sellerId}`;
  if (n !== 1) throw problem("The bazaar account of this payment was not found.");
}
export const allSellers = (): Promise<any[]> => prisma.$queryRaw`SELECT s.id, s.name, s.phone, s.city, s.blocked, to_char(s."endsOn",'YYYY-MM-DD') AS "endsOn", m."memberNo", (m.id IS NOT NULL) AS member, (SELECT count(*)::int FROM "ShopItem" i WHERE i."sellerId" = s.id AND i.status <> 'removed' AND NOT i.sold) AS items,
  EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType" = 'bazaar' AND p."sourceRecordId" = s.id AND p.status = 'pending') AS paying
  FROM "BazaarSeller" s LEFT JOIN "Member" m ON m.id = s."memberId" AND m.status = 'approved' AND NOT COALESCE(m."isArchived", false) ORDER BY s."createdAt" DESC LIMIT 1000`;
