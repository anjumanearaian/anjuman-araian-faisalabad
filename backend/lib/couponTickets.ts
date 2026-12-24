// GOV-03/05/09: numbered coupons. One customer gets one number for one coupon, and a number works once.
import { randomInt } from "node:crypto";
import prisma from "./prisma";
import { couponsOf, couponState, publicOffers, type Coupon } from "./businessExtras";
import { currentBusinessFees } from "./membershipFeeSchedule";
import { readSerial, type CouponDesk, type TicketView } from "./couponTypes";

const problem = (message: string, status = 409) => Object.assign(new Error(message), { status });
/** The coupons keep working if the new table is not there yet. */
export const ticketsReady = async (db: any = prisma): Promise<boolean> => (await db.$queryRaw`SELECT to_regclass('public."CouponTicket"') IS NOT NULL AS ready`)[0]?.ready === true;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const tail = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
export type Holder = { key: string; name: string };
export type Desk = "shop" | "office";

const WHY = { not_started: "This coupon has not started yet.", ended: "This coupon has ended.", closed: "This coupon is closed." } as const;
const WAS_USED = (at: Date | string) => `Already used on ${new Date(at).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" })}. It cannot be used again.`;

/** Gives the next number of this coupon. A second request of the same person returns the first number. */
export async function giveTicket(tx: any, code: string, holder: Holder, givenBy: "self" | Desk): Promise<{ serial: string; isNew: boolean; businessId: string }> {
  const [coupon] = await tx.$queryRaw`SELECT id, code, "businessId" FROM "BusinessCoupon" WHERE code = ${code} FOR UPDATE`;
  if (!coupon) throw problem("No coupon has this code.", 404);
  const [old] = await tx.$queryRaw`SELECT serial FROM "CouponTicket" WHERE "couponId" = ${coupon.id} AND "holderKey" = ${holder.key}`;
  if (old) return { serial: old.serial, isNew: false, businessId: coupon.businessId };
  // The coupon row is locked, so two people at the same moment never get the same number.
  const [{ next }] = await tx.$queryRaw`SELECT COALESCE(max("number"), 0)::int + 1 AS next FROM "CouponTicket" WHERE "couponId" = ${coupon.id}`;
  const serial = `${coupon.code}-${String(next).padStart(4, "0")}-${tail()}`;
  await tx.$executeRaw`INSERT INTO "CouponTicket" ("couponId", "number", serial, "holderKey", "holderName", "givenBy") VALUES (${coupon.id}, ${next}::int, ${serial}, ${holder.key}, ${holder.name.slice(0, 120)}, ${givenBy})`;
  return { serial, isNew: true, businessId: coupon.businessId };
}
export type FoundTicket = { id: string; businessId: string; holderKey: string; view: TicketView };
/** One number with its offer. The name is included here; the route removes it for strangers. */
export async function findTicket(value: unknown): Promise<FoundTicket | null> {
  const serial = readSerial(value);
  if (!serial) return null;
  const [t]: any[] = await prisma.$queryRaw`SELECT t.*, c.code, c."businessId", m."memberNo" FROM "CouponTicket" t JOIN "BusinessCoupon" c ON c.id = t."couponId" LEFT JOIN "Member" m ON t."holderKey" = 'm:' || m.id WHERE t.serial = ${serial}`;
  if (!t) return null;
  const [offer] = await publicOffers({ code: t.code });
  if (!offer) return null; // the business is not on the website now
  return { id: t.id, businessId: t.businessId, holderKey: t.holderKey, view: { serial, number: t.number, state: t.usedAt ? "used" : offer.state, givenOn: t.createdAt.toISOString(), usedAt: t.usedAt?.toISOString() || null, offer, holderName: t.holderName, memberNo: t.memberNo, canUse: false } };
}
/** Closes the number. Of two presses at the same moment only one succeeds. */
export async function markUsed(tx: any, t: FoundTicket, by: string, desk: Desk) {
  if (t.view.state !== "open" && t.view.state !== "used") throw problem(WHY[t.view.state]);
  const done = await tx.$executeRaw`UPDATE "CouponTicket" SET "usedAt" = now(), "usedBy" = ${by}, "usedAtDesk" = ${desk} WHERE id = ${t.id} AND "usedAt" IS NULL`;
  if (done === 1) return;
  const [now] = await tx.$queryRaw`SELECT "usedAt" FROM "CouponTicket" WHERE id = ${t.id}`;
  throw problem(now?.usedAt ? WAS_USED(now.usedAt) : "This coupon number was not found.", now ? 409 : 404);
}
/** A customer at the counter without a number: a member by the member number, anyone else by the mobile number. */
export async function counterHolder(membersOnly: boolean, who: string): Promise<Holder> {
  const text = who.trim(), digits = text.replace(/\D/g, "");
  const [m]: any[] = await prisma.$queryRaw`SELECT id, "fullName", status FROM "Member" WHERE lower("memberNo") = lower(${text}) AND NOT COALESCE("isArchived", false)`;
  if (m?.status === "approved") return { key: "m:" + m.id, name: m.fullName };
  if (membersOnly) throw problem(m ? "This membership is not active now." : "No member has this number. This coupon is only for members.", 400);
  if (!/^(0|92|0092)?3\d{9}$/.test(digits)) throw problem("Write the member number, or a mobile number such as 0300 1234567.", 400);
  const last = digits.slice(-10);
  return { key: "p:" + last, name: `Mobile 0${last}` };
}
/** All coupons of one business with their numbers, for the shop and the office. */
export async function couponDesk(businessId: string): Promise<CouponDesk> {
  if (!(await ticketsReady())) return { ready: false, coupons: [], tickets: [] };
  const [coupons, fees, [b], counts, tickets] = await Promise.all([
    couponsOf(businessId), currentBusinessFees(prisma),
    prisma.$queryRaw<any[]>`SELECT status, "sponsorshipPackage" FROM "Business" WHERE id = ${businessId}`,
    prisma.$queryRaw<any[]>`SELECT t."couponId", count(*)::int AS given, count(t."usedAt")::int AS used FROM "CouponTicket" t JOIN "BusinessCoupon" c ON c.id = t."couponId" WHERE c."businessId" = ${businessId} GROUP BY t."couponId"`,
    prisma.$queryRaw<any[]>`SELECT t.*, m."memberNo" FROM "CouponTicket" t JOIN "BusinessCoupon" c ON c.id = t."couponId" LEFT JOIN "Member" m ON t."holderKey" = 'm:' || m.id WHERE c."businessId" = ${businessId} ORDER BY COALESCE(t."usedAt", t."createdAt") DESC LIMIT 300`,
  ]);
  const allowed = b?.status === "approved" && Boolean(fees.find((p) => p.key === b.sponsorshipPackage)?.coupons);
  return { ready: true, coupons: coupons.map((c) => { const n = counts.find((x) => x.couponId === c.id); return { id: c.id, code: c.code, discount: c.discount, title: c.title, membersOnly: c.membersOnly, endsOn: c.endsOn, state: couponState(c, allowed), given: n?.given || 0, used: n?.used || 0 }; }),
    tickets: tickets.map((t) => ({ couponId: t.couponId, serial: t.serial, number: t.number, holderName: t.holderName, memberNo: t.memberNo, givenBy: t.givenBy, givenOn: t.createdAt.toISOString(), usedAt: t.usedAt?.toISOString() || null })) };
}
/** A coupon made by mistake is deleted with its unused numbers. After the first use it can only be closed. */
export async function deleteCoupon(tx: any, businessId: string, couponId: string): Promise<{ coupon: Coupon; numbers: number }> {
  await tx.$queryRaw`SELECT id FROM "BusinessCoupon" WHERE id = ${couponId} FOR UPDATE`;
  const coupon = (await couponsOf(businessId, tx)).find((c) => c.id === couponId);
  if (!coupon) throw problem("Coupon not found", 404);
  const [n] = (await ticketsReady(tx)) ? await tx.$queryRaw`SELECT count(*)::int AS given, count("usedAt")::int AS used FROM "CouponTicket" WHERE "couponId" = ${couponId}` : [{ given: 0, used: 0 }];
  if (n.used) throw problem(`${n.used === 1 ? "One customer has" : `${n.used} customers have`} already used this coupon, so its record must stay. Press Close instead.`);
  await tx.$executeRaw`DELETE FROM "BusinessCoupon" WHERE id = ${couponId}`;
  return { coupon, numbers: n.given };
}
export async function usedNumbers(businessId: string): Promise<number> {
  return (await ticketsReady()) ? (await prisma.$queryRaw<any[]>`SELECT count(*)::int AS n FROM "CouponTicket" t JOIN "BusinessCoupon" c ON c.id = t."couponId" WHERE c."businessId" = ${businessId} AND t."usedAt" IS NOT NULL`)[0].n : 0;
}
