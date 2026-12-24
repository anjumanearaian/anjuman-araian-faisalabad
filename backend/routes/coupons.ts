// GOV-03/05/09: a customer gets a coupon number, the shop checks it and closes it. The office has the same desk.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin, signedInMember } from "../middleware/auth";
import { ownMember } from "../lib/ownMember";
import { ownedBusinesses, shopOwner } from "../lib/businessShop";
import { publicOffers } from "../lib/businessExtras";
import { counterHolder, couponDesk, type Desk, findTicket, type FoundTicket, giveTicket, type Holder, markUsed, ticketsReady } from "../lib/couponTickets";
import { auditBusiness } from "./businesses";

const router = Router(), Id = z.string().uuid();
const no = (status: number, message: string) => Object.assign(new Error(message), { status });
const run = (job: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { res.set("Cache-Control", "private, no-store"); await job(req, res); } catch (error: any) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again." });
    if ([400, 403, 404, 409].includes(error?.status)) return void res.status(error.status).json({ error: error.message });
    next(error);
  }
};
const ready = async (_req: Request, res: Response, next: NextFunction) => { try { if (await ticketsReady()) return next(); res.status(503).json({ error: "Coupon numbers are not switched on yet." }); } catch (e) { next(e); } };
const NOT_FOUND = "No coupon has this number. Check it letter by letter.";

/** Who the signed-in person is as a customer. */
async function customer(req: Request): Promise<(Holder & { member: boolean }) | null> {
  const user = (req as any).user || {}, member = await ownMember(req);
  if (member) return { key: "m:" + member.id, name: member.fullName, member: member.status === "approved" };
  if (user.role !== "applicant") return null;
  const account = await prisma.authUser.findUnique({ where: { id: String(user.id) }, select: { name: true, email: true } });
  // The shop sees a name or a shortened email, never the full address.
  return account && { key: "a:" + user.id, name: account.name?.trim() || account.email.replace(/^(.{2}).*(@.*)$/, "$1***$2"), member: false };
}
const ownsShop = async (req: Request, businessId: string) => { const who = await shopOwner(req); return Boolean(who && (await ownedBusinesses(who)).includes(businessId)); };
const show = async (req: Request, res: Response, serial: string, status = 200) => { const t = await findTicket(serial); if (!t) throw no(404, NOT_FOUND); res.status(status).json({ ticket: { ...t.view, canUse: t.view.state === "open" } }); };

// ─── The customer ───
router.get("/mine/:code", requireMember, ready, run(async (req, res) => {
  const me = await customer(req), code = String(req.params.code).toUpperCase();
  const [t]: any[] = me ? await prisma.$queryRaw`SELECT t.serial FROM "CouponTicket" t JOIN "BusinessCoupon" c ON c.id = t."couponId" WHERE c.code = ${code} AND t."holderKey" = ${me.key}` : [];
  res.json({ member: Boolean(me?.member), ticket: (t && (await findTicket(t.serial))?.view) || null });
}));
router.post("/mine/:code", requireMember, ready, run(async (req, res) => {
  const me = await customer(req), code = String(req.params.code).toUpperCase(), [offer] = await publicOffers({ code });
  if (!me) throw no(403, "Sign in as a member or with your email first.");
  if (!offer) throw no(404, "No coupon has this code.");
  if (offer.state !== "open") throw no(409, "This coupon is not open today.");
  if (offer.membersOnly && !me.member) throw no(403, "This coupon is only for approved members of the Anjuman.");
  const { serial, isNew } = await prisma.$transaction((tx: any) => giveTicket(tx, offer.code, me, "self"));
  res.status(isNew ? 201 : 200).json({ ticket: (await findTicket(serial))!.view });
}));

// ─── A number that was scanned or typed ───
async function seen(req: Request): Promise<{ t: FoundTicket; shop: boolean; own: boolean }> {
  const t = await findTicket(req.params.serial);
  if (!t) throw no(404, NOT_FOUND);
  const user = await signedInMember(req);
  if (!user) return { t, shop: false, own: false };
  (req as any).user = user;
  return { t, shop: await ownsShop(req, t.businessId), own: (await customer(req))?.key === t.holderKey };
}
router.get("/number/:serial", ready, run(async (req, res) => {
  const { t, shop, own } = await seen(req), { holderName, memberNo, ...open } = t.view;
  res.json({ ticket: { ...open, ...(shop || own ? { holderName, memberNo } : {}), canUse: shop && t.view.state === "open" } });
}));
const use = async (req: Request, t: FoundTicket, desk: Desk) => prisma.$transaction(async (tx: any) => {
  await markUsed(tx, t, String((req as any).user.id), desk);
  await auditBusiness(tx, req, t.businessId, "coupon_number_used", null, { serial: t.view.serial, holder: t.view.holderName, desk });
});
router.post("/number/:serial/use", requireMember, ready, run(async (req, res) => {
  const { t, shop } = await seen(req);
  if (!shop) throw no(403, "Only the shop of this coupon can close it. Sign in with the account of the business.");
  await use(req, t, "shop"); await show(req, res, t.view.serial);
}));

// ─── The desk of the shop and of the office ───
const Give = z.object({ code: z.string().regex(/^AEA-[A-Z0-9]{6}$/), who: z.string().trim().min(1, "Write the member number or mobile number.").max(100) }).strict();
const give = (desk: Desk) => async (req: Request, res: Response) => {
  const businessId = Id.parse(req.params.id), v = Give.parse(req.body);
  const [offer] = await publicOffers({ code: v.code, businessId });
  if (!offer) throw no(404, "This coupon was not found.");
  if (offer.state !== "open") throw no(409, "This coupon is not open today.");
  const holder = await counterHolder(offer.membersOnly, v.who);
  const { serial, isNew } = await prisma.$transaction(async (tx: any) => { const done = await giveTicket(tx, v.code, holder, desk); if (done.isNew) await auditBusiness(tx, req, businessId, "coupon_number_given", null, { serial: done.serial, holder: holder.name, desk }); return done; });
  await show(req, res, serial, isNew ? 201 : 200);
};
const myShop = async (req: Request, _res: Response, next: NextFunction) => { try { if (await ownsShop(req, String(req.params.id))) return next(); _res.status(404).json({ error: "This business is not connected to your account." }); } catch (e) { next(e); } };
/** The desk finds only numbers of its own shop. */
const check = async (req: Request, res: Response) => { const t = await findTicket(req.params.serial); if (!t) throw no(404, NOT_FOUND); if (t.businessId !== req.params.id) throw no(409, "This coupon belongs to another business."); await show(req, res, t.view.serial); };
for (const [base, desk, guard] of [["/desk", "shop", [requireMember, myShop]], ["/office", "office", [requireWelfareAdmin]]] as Array<[string, Desk, any[]]>) {
  router.get(base + "/:id", ...guard, run(async (req, res) => { res.json(await couponDesk(Id.parse(req.params.id))); }));
  router.post(base + "/:id/give", ...guard, ready, run(give(desk)));
  router.get(base + "/:id/number/:serial", ...guard, ready, run(check));
  router.post(base + "/:id/number/:serial/use", ...guard, ready, run(async (req, res) => {
    const t = await findTicket(req.params.serial);
    if (!t || t.businessId !== req.params.id) throw no(404, NOT_FOUND);
    await use(req, t, desk); await show(req, res, t.view.serial);
  }));
}
export default router;
