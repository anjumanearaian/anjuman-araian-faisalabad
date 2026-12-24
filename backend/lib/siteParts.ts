// GOV-02/05/09: which parts of the website are open, and the server side of a closed part. Nothing is deleted when a part closes.
import type { NextFunction, Request, Response } from "express";
import prisma from "./prisma";
import { partOpen, readParts, type PartKey, type Parts } from "./sitePartList";
import { signedInOffice } from "../middleware/auth";

const MODULE = "website_parts";
/** The newest record counts. Every change stays in the governance history with the name of the officer. */
export async function savedParts(db: any = prisma): Promise<Parts> {
  const [row]: any[] = await db.$queryRaw`SELECT "afterData"->'parts' AS parts FROM "GovernanceAuditLog" WHERE module = ${MODULE} ORDER BY "createdAt" DESC, id DESC LIMIT 1`;
  return readParts(row?.parts);
}
export async function savePart(user: any, key: PartKey, open: boolean): Promise<Parts> {
  return prisma.$transaction(async (tx: any) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${MODULE}))`;
    const before = await savedParts(tx), after = { ...before, [key]: open };
    if (before[key] !== open) await tx.$executeRaw`INSERT INTO "GovernanceAuditLog" (module, "recordId", action, "actorAdminId", "actorName", "actorRole", "beforeData", "afterData", "createdAt")
      VALUES (${MODULE}, ${key}, ${open ? "website_part_opened" : "website_part_closed"}, ${user?.id ? String(user.id) : null}, ${String(user?.username || user?.email || "Admin")}, ${user?.role ? String(user.role) : null}, ${JSON.stringify({ parts: before })}::jsonb, ${JSON.stringify({ parts: after })}::jsonb, clock_timestamp() AT TIME ZONE 'UTC')`;
    return after;
  });
}
/** For public answers without a visitor, such as link previews, short links and the sitemap. */
export const isOpen = async (key: PartKey) => partOpen(await savedParts(), key);
/** Open for this visitor: the part is open, or an officer looks at it before it opens. */
export const openFor = async (req: Request, key: PartKey) => (await isOpen(key)) || (await signedInOffice(req));

// What a closed part answers. Lists become empty, so other pages keep working; everything else is refused in plain words.
const CLOSED: Array<{ part: PartKey; path: RegExp; method?: string; empty?: object }> = [
  { part: "matrimonial", path: /^\/matrimonial\/cards$/, empty: { cards: [] } },
  { part: "matrimonial", path: /^\/matrimonial(\/|$)/ },
  { part: "business", path: /^\/businesses\/published$/, empty: { businesses: [], pagination: { total: 0, page: 1, limit: 0, totalPages: 0 } } },
  { part: "business", path: /^\/businesses\/(profile\/[^/]+|submit)$/ },
  { part: "business", path: /^\/shop\/(mine|contact)(\/|$)/ },
  { part: "coupons", path: /^\/businesses\/offers$/, empty: { offers: [] } },
  { part: "coupons", path: /^\/coupons\/desk\/[^/]+$/, method: "GET", empty: { ready: false, coupons: [], tickets: [] } },
  { part: "coupons", path: /^\/(businesses\/offer|coupons\/(mine|number|desk))\// },
  { part: "bazaar", path: /^\/shop\/(item|seller)(\/|$)/ },
  { part: "bazaar", path: /^\/shop\/mine\/.+/ },
  { part: "services", path: /^\/service-listings\/published$/, empty: { listings: [] } },
  { part: "services", path: /^\/service-listings$/, method: "POST" },
];
export const closedRules = (path: string, method: string) => CLOSED.filter((r) => r.path.test(path) && (!r.method || r.method === method));
export async function partGate(req: Request, res: Response, next: NextFunction) {
  try {
    const rules = closedRules(req.path.replace(/\/+$/, ""), req.method);
    if (!rules.length) return next();
    const parts = await savedParts(), rule = rules.find((r) => !partOpen(parts, r.part));
    if (!rule || (await signedInOffice(req))) return next();
    res.set("Cache-Control", "private, no-store");
    if (rule.empty) return void res.json(rule.empty);
    res.status(403).json({ error: "This part of the website is closed for now. Your information is safe. Please come back later or contact the office.", closed: true });
  } catch (error) { next(error); }
}
