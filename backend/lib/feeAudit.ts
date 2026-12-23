import type { Prisma } from "@prisma/client";
// GOV-04/09: every fee decision also appears in the Finance audit trail (append-only table, protected by its own trigger).
type Officer = { id: string | null; name: string };
export async function writeFinanceAudit(tx: Prisma.TransactionClient, who: Officer, action: string, before: unknown, after: unknown): Promise<string | null> {
  const [store] = await tx.$queryRaw<Array<{ ready: boolean }>>`SELECT to_regclass('public."FinanceAuditLog"') IS NOT NULL AS ready`;
  if (!store?.ready) return null;
  const [row] = await tx.$queryRaw<Array<{ id: string }>>`INSERT INTO "FinanceAuditLog" (id,action,"actorAdminId","actorName","beforeData","afterData","createdAt")
    VALUES (gen_random_uuid()::text,${action},${who.id},${who.name},${JSON.stringify(before)}::jsonb,${JSON.stringify(after)}::jsonb,clock_timestamp() AT TIME ZONE 'UTC') RETURNING id`;
  return row.id;
}
