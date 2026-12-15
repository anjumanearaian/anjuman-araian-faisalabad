import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {MASTER_EMAIL} from "./email";
import {singleSuperAdminMode} from "./matrimonialBaselinePolicy";
// GOV-04/09: reuse the configured officer, then exactly one verified Finance Secretary.
// During explicitly enabled single-office operation, use the central official mailbox.
export async function financeReviewRecipient(db:Prisma.TransactionClient):Promise<string|undefined>{
  const configured=process.env.FINANCE_SECRETARY_EMAIL?.trim();
  if(configured)return z.string().email().safeParse(configured).success?configured:undefined;
  const officers=await db.$queryRaw<{email:string}[]>`SELECT lower(a.username) AS email FROM "Admin" a WHERE a.role='finance_secretary' AND EXISTS(SELECT 1 FROM "AuthUser" u WHERE lower(u.email)=lower(a.username) AND u."verifiedAt" IS NOT NULL) LIMIT 2`.catch(()=>[]);
  if(officers.length===1&&z.string().email().safeParse(officers[0].email).success)return officers[0].email;
  if(singleSuperAdminMode()&&z.string().email().safeParse(MASTER_EMAIL).success)return MASTER_EMAIL;
  return undefined;
}
