// GOV-01/05/09: office accounts. Only a Super Admin makes them, chooses their parts, switches them off or gives a new password.
// Every change is kept in the governance history. An account is never deleted, so old records keep their author.
import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "../lib/prisma";
import { ADMIN_ROLE_OPTIONS, currentOfficer, requireSuperAdmin } from "../middleware/auth";
import { cleanAccess, type Access } from "../lib/officeAreas";
import { officeRow } from "../lib/officeAccess";

const router = Router(), MODULE = "office_accounts";
const no = (status: number, message: string) => Object.assign(new Error(message), { status });
const run = (job: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { res.set("Cache-Control", "private, no-store"); await job(req, res); } catch (error: any) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again." });
    if ([400, 401, 403, 404, 409].includes(error?.status)) return void res.status(error.status).json({ error: error.message });
    next(error);
  }
};
const Password = z.string().min(12, "The password needs at least 12 letters or numbers.").max(128, "The password is too long.");
const Rights = { name: z.string().trim().max(100), role: z.enum(ADMIN_ROLE_OPTIONS), access: z.record(z.string(), z.array(z.string()).max(8)).nullable() };
/** Limits are only for the role "admin"; without any part the account could do nothing. */
function limits(v: { role: string; access: unknown }): Access | null {
  if (v.role !== "admin" || v.access === null) return null;
  const access = cleanAccess(v.access);
  if (!Object.keys(access).length) throw no(400, "Switch on at least one power for this account.");
  return access;
}
type Account = { id: string; username: string; role: string; createdAt: Date; name: string; access: Access | null; active: boolean };
const read = async (db: any, id?: string): Promise<Account[]> => (await db.$queryRaw`SELECT a.id, a.username, a.role, a."createdAt", COALESCE(o.name, '') AS name, o.access, COALESCE(o.active, true) AS active
  FROM "Admin" a LEFT JOIN "OfficeAccess" o ON o."adminId" = a.id WHERE ${id ?? null}::text IS NULL OR a.id = ${id ?? null} ORDER BY a."createdAt"`).map((r: any) => ({ ...r, access: r.role === "admin" && r.access ? cleanAccess(r.access) : null }));
const save = (tx: any, id: string, v: { name: string; access: Access | null; active: boolean }, signOut: boolean) => tx.$executeRaw`INSERT INTO "OfficeAccess" ("adminId", name, access, active, "signedOutAt") VALUES (${id}, ${v.name}, ${v.access ? JSON.stringify(v.access) : null}::jsonb, ${v.active}, ${signOut ? new Date() : null})
  ON CONFLICT ("adminId") DO UPDATE SET name = EXCLUDED.name, access = EXCLUDED.access, active = EXCLUDED.active, "signedOutAt" = COALESCE(EXCLUDED."signedOutAt", "OfficeAccess"."signedOutAt"), "updatedAt" = now()`;
async function record(tx: any, req: Request, id: string, action: string, before: unknown, after: unknown) {
  const u: any = (req as any).user, [me]: any[] = await tx.$queryRaw`SELECT username FROM "Admin" WHERE id = ${String(u.id)}`;
  await tx.$executeRaw`INSERT INTO "GovernanceAuditLog" (module, "recordId", action, "actorAdminId", "actorName", "actorRole", "beforeData", "afterData", "createdAt")
    VALUES (${MODULE}, ${id}, ${action}, ${String(u.id)}, ${me?.username || "Super Admin"}, ${String(u.role)}, ${JSON.stringify(before ?? null)}::jsonb, ${JSON.stringify(after ?? null)}::jsonb, clock_timestamp() AT TIME ZONE 'UTC')`;
}
const shown = ({ username, role, name, access, active }: Account) => ({ username, role, name, access, active });

/** What the signed-in officer may open. The menu follows this answer; the server checks every address again. */
router.get("/me", run(async (req, res) => {
  const user = await currentOfficer(req);
  if (!user) throw no(401, "Your session has ended. Please sign in again.");
  const [row, admin] = [await officeRow(user.id), await prisma.admin.findUnique({ where: { id: user.id }, select: { username: true } })];
  res.json({ id: user.id, username: admin?.username || "", name: row?.name || "", role: user.role, access: user.access || null });
}));

router.use(requireSuperAdmin);
router.get("/", run(async (req, res) => {
  const [accounts, history] = await Promise.all([read(prisma), prisma.$queryRaw`SELECT "recordId" AS "accountId", action, "actorName", "createdAt", "beforeData" AS before, "afterData" AS after FROM "GovernanceAuditLog" WHERE module = ${MODULE} ORDER BY "createdAt" DESC, id DESC LIMIT 50`]);
  res.json({ me: String((req as any).user.id), accounts, history });
}));
router.post("/", run(async (req, res) => {
  const v = z.object({ ...Rights, username: z.string().trim().toLowerCase().email("Write a correct email address.").max(254), password: Password }).strict().parse(req.body), access = limits(v), password = await bcrypt.hash(v.password, 12);
  const id = await prisma.$transaction(async (tx: any) => {
    if (await tx.admin.findFirst({ where: { username: { equals: v.username, mode: "insensitive" } }, select: { id: true } })) throw no(409, "An account with this email already exists.");
    const made = await tx.admin.create({ data: { username: v.username, password, role: v.role }, select: { id: true } });
    await save(tx, made.id, { name: v.name, access, active: true }, false);
    const [after] = await read(tx, made.id);
    await record(tx, req, made.id, "office_account_created", null, shown(after));
    return made.id as string;
  });
  res.status(201).json((await read(prisma, id))[0]);
}));
/** Locks all accounts for a moment, so two changes together can never remove the last Super Admin. */
async function change(req: Request, action: string | ((before: Account, after: Account) => string), next: (before: Account) => { role?: string; name?: string; access?: Access | null; active?: boolean; signOut?: boolean; password?: string }) {
  const id = z.string().min(1).max(100).parse(String(req.params.id));
  return prisma.$transaction(async (tx: any) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${MODULE}))`;
    const all = await read(tx), before = all.find((a) => a.id === id);
    if (!before) throw no(404, "This account was not found.");
    const v = next(before), role = v.role ?? before.role, active = v.active ?? before.active, self = id === String((req as any).user.id);
    if (self && (role !== before.role || !active)) throw no(400, "You cannot change your own role or switch off your own account.");
    if (before.role === "super_admin" && (role !== "super_admin" || !active) && all.filter((a) => a.role === "super_admin" && a.active && a.id !== id).length === 0) throw no(400, "One Super Admin account must always stay on.");
    if (role !== before.role || v.password) await tx.admin.update({ where: { id }, data: { role, ...(v.password ? { password: v.password } : {}) } });
    await save(tx, id, { name: v.name ?? before.name, access: v.access === undefined ? (role === "admin" ? before.access : null) : v.access, active }, Boolean(v.signOut) || !active);
    const [after] = await read(tx, id);
    await record(tx, req, id, typeof action === "string" ? action : action(before, after), shown(before), shown(after));
    return after;
  });
}
router.put("/:id", run(async (req, res) => {
  const v = z.object({ ...Rights, active: z.boolean() }).strict().parse(req.body), access = limits(v);
  res.json(await change(req, (b, a) => (b.active !== a.active ? (a.active ? "office_account_switched_on" : "office_account_switched_off") : "office_account_changed"), () => ({ ...v, access })));
}));
router.post("/:id/password", run(async (req, res) => {
  const { password } = z.object({ password: Password }).strict().parse(req.body), hash = await bcrypt.hash(password, 12);
  await change(req, "office_password_changed", () => ({ password: hash, signOut: true }));
  res.json({ saved: true });
}));
router.post("/:id/sign-out", run(async (req, res) => { await change(req, "office_account_signed_out", () => ({ signOut: true })); res.json({ done: true }); }));
export default router;
