import { Router, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import rateLimit from "express-rate-limit";
import prisma from "../lib/prisma";
import { requireSuperAdmin } from "../middleware/auth";
import {
  Query, PlanPart, captureSchema, buildPlan, readPart, reconciliation, sha256, validRecipient, environmentNames,
  signValue, verifyValue, directBackupEnabled as enabledFor,
} from "../lib/directBackup";

// AEA-BK-03 / GOV-01/04/05/09/10/11/12. One-click encrypted complete backup for the Super Admin.
// Read-only transactions; every byte is age-encrypted to the owner's offline PUBLIC key on the server.
// Disabled unless AEA_DIRECT_BACKUP_ENABLED=true and AEA_BACKUP_AGE_RECIPIENT is a valid public key.
const router = Router();
router.use(requireSuperAdmin);
router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); res.set("X-Robots-Tag", "noindex"); next(); });
const actorKey = (req: Request) => "bk:" + String((req as any).user?.id || "unknown");
router.use(rateLimit({ windowMs: 60 * 60 * 1000, limit: 6000, keyGenerator: actorKey, standardHeaders: true, legacyHeaders: false }));
const startLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 6, keyGenerator: actorKey, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many backup requests. Try again later." } });

const recipient = () => process.env.AEA_BACKUP_AGE_RECIPIENT?.trim();
export const directBackupEnabled = () => enabledFor(process.env);
const sign = (value: unknown) => signValue(String(process.env.JWT_SECRET), value);
const verify = (value: unknown, sig: unknown) => verifyValue(String(process.env.JWT_SECRET), value, sig);
async function readOnly<T>(fn: (q: Query) => Promise<T>): Promise<T> {
  type Tx = { $executeRawUnsafe(sql: string): Promise<unknown>; $queryRawUnsafe(sql: string, ...p: unknown[]): Promise<unknown> };
  return prisma.$transaction(async (tx: Tx) => {
    await tx.$executeRawUnsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '45s'");
    return fn((sql, params = []) => tx.$queryRawUnsafe(sql, ...params) as Promise<any[]>);
  }, { timeout: 55_000, maxWait: 10_000 });
}
// Loaded on first use so a library problem can only affect backups, never the rest of the API.
let ageModule: Promise<typeof import("age-encryption")> | null = null;
async function encrypt(data: Uint8Array) {
  ageModule ??= Promise.resolve().then(() => require("age-encryption") as typeof import("age-encryption"));
  const { Encrypter } = await ageModule;
  const e = new Encrypter();
  e.addRecipient(recipient()!);
  return Buffer.from(await e.encrypt(data));
}
const unavailable = (res: Response, status = 503) =>
  res.status(status).json({ error: "Direct backup is unavailable. No backup has been certified." });
const toJson = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)));

router.get("/", (_req, res) => {
  const r = recipient();
  res.json({
    enabled: directBackupEnabled(),
    keyFingerprint: validRecipient(r) ? sha256(Buffer.from(r)).slice(0, 16) : null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
    deployment: process.env.VERCEL_DEPLOYMENT_ID || null,
  });
});

router.post("/start", startLimiter, async (req, res) => {
  if (!directBackupEnabled()) return void unavailable(res);
  try {
    const backupId = randomUUID();
    const startedAt = new Date().toISOString();
    const { plan, recon } = await readOnly(async (q) => {
      const schema = await captureSchema(q);
      return { plan: await buildPlan(q, schema), recon: toJson(await reconciliation(q)) };
    });
    const ticket = { backupId, startedAt, planHash: sha256(Buffer.from(JSON.stringify(plan))), parts: plan.length, recon };
    console.info("[AEA_DIRECT_BACKUP_START]", { backupId, actor: (req as any).user?.id, parts: plan.length });
    res.json({
      ticket, ticketSig: sign(ticket),
      parts: plan.map((part) => ({ part, sig: sign({ backupId, part }) })),
      commit: process.env.VERCEL_GIT_COMMIT_SHA || null, deployment: process.env.VERCEL_DEPLOYMENT_ID || null,
    });
  } catch (e) {
    console.error("[AEA_DIRECT_BACKUP_START_FAILED]", e instanceof Error ? e.message.slice(0, 120) : "error");
    unavailable(res);
  }
});

router.post("/part", async (req, res) => {
  if (!directBackupEnabled()) return void unavailable(res);
  const { backupId, part, sig } = req.body || {};
  if (typeof backupId !== "string" || !part || !verify({ backupId, part }, sig)) return void res.status(400).json({ error: "Invalid backup part." });
  try {
    const plain = await readOnly(async (q) => readPart(q, await captureSchema(q), part as PlanPart));
    const cipher = await encrypt(plain);
    res.set("Content-Type", "application/octet-stream");
    res.set("X-AEA-Plain-SHA256", sha256(plain));
    res.set("X-AEA-Plain-Size", String(plain.length));
    res.send(cipher);
  } catch (e) {
    console.error("[AEA_DIRECT_BACKUP_PART_FAILED]", { backupId, name: String(part?.name).slice(0, 80) });
    unavailable(res);
  }
});

router.post("/finish", async (req, res) => {
  if (!directBackupEnabled()) return void unavailable(res);
  const { ticket, ticketSig, parts } = req.body || {};
  const bad = !ticket || !verify(ticket, ticketSig) || !Array.isArray(parts) || parts.length !== ticket.parts
    || parts.some((p: any) => !p?.part || !verify({ backupId: ticket.backupId, part: p.part }, p.sig)
      || !/^[a-f0-9]{64}$/.test(p.plainSha256) || !/^[a-f0-9]{64}$/.test(p.cipherSha256))
    || sha256(Buffer.from(JSON.stringify(parts.map((p: any) => p.part)))) !== ticket.planHash;
  if (bad) return void res.status(400).json({ error: "Backup is incomplete or altered. Start again." });
  try {
    const end = toJson(await readOnly(reconciliation));
    const consistent = JSON.stringify(end) === JSON.stringify(ticket.recon);
    const manifest = {
      format: "aea-direct-1", task: "AEA-BK-03", backupId: ticket.backupId, startedAt: ticket.startedAt, finishedAt: new Date().toISOString(),
      commit: process.env.VERCEL_GIT_COMMIT_SHA || null, deployment: process.env.VERCEL_DEPLOYMENT_ID || null,
      source: process.env.VERCEL_GIT_COMMIT_SHA ? `https://github.com/anjumanearaian/anjuman-araian-faisalabad/archive/${process.env.VERCEL_GIT_COMMIT_SHA}.zip` : null,
      environmentNames: environmentNames(process.env), reconciliation: ticket.recon, reconciliationAtEnd: end, consistent,
      parts: parts.map((p: any) => ({ part: p.part, plainSha256: p.plainSha256, cipherSha256: p.cipherSha256 })),
      restoreTest: "pending",
    };
    console.info("[AEA_DIRECT_BACKUP_FINISH]", { backupId: ticket.backupId, actor: (req as any).user?.id, parts: parts.length, consistent });
    res.set("Content-Type", "application/octet-stream");
    res.set("X-AEA-Consistent", String(consistent));
    res.send(await encrypt(Buffer.from(JSON.stringify(manifest))));
  } catch {
    unavailable(res);
  }
});

export default router;
