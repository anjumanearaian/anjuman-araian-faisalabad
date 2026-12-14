// GOV-05/09/11: metadata-only database preflight. No DDL, writes or personal rows.
// Requires an explicitly supplied DATABASE_URL for the approved test environment.
const {PrismaClient}=require("@prisma/client");
const tables=["Admin","AuthUser","Member","FormDraft","StoredFile","Matrimonial","MatrimonialMatchRequest","MatrimonialAuditLog","MatrimonialCaseReview","MatrimonialOfficeEvidence","FamilyIntroEvent","MatrimonialConnection","FinanceTransaction","MatrimonialManagerSetting"];
const fields={Matrimonial:["candidateConsent","candidateConsentAt","applicationSource","relationToCandidate","isActive","privacyData"],MatrimonialMatchRequest:["photoAccessStatus","contactAccessStatus","privateIntro"],MatrimonialAuditLog:["details","createdAt"]};
async function main(){
 if(!process.env.DATABASE_URL||process.env.AEA_SCHEMA_PREFLIGHT!=="metadata-only")throw Error("Explicit metadata-only preflight authorization required.");
 const db=new PrismaClient();
 try{
  const result=await db.$transaction(async tx=>{
   await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
   const relations=await tx.$queryRawUnsafe("SELECT c.relname AS name,c.relrowsecurity AS rls,has_table_privilege('anon',c.oid,'SELECT') AS anon_read,has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_read FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'");
   const cols=await tx.$queryRawUnsafe("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'");
   return {relations,cols};
  });
  const checks=[];
  for(const name of tables){
   const row=result.relations.find(x=>x.name===name);
   checks.push({check:"table "+name,pass:!!row});
   if(row)checks.push({check:"restricted "+name,pass:row.rls===true&&row.anon_read===false&&row.authenticated_read===false});
  }
  for(const [name,columns] of Object.entries(fields))for(const column of columns)checks.push({check:name+"."+column,pass:result.cols.some(c=>c.table_name===name&&c.column_name===column)});
  const failed=checks.filter(x=>!x.pass);
  console.log(JSON.stringify({status:failed.length?"FAIL":"PASS",checks,scope:"Schema metadata and direct SELECT grants only. Not application authorization or recovery QA."},null,2));
  if(failed.length)process.exitCode=1;
 }finally{await db.$disconnect();}
}
main().catch(()=>{console.error("Metadata preflight unavailable; verify the approved database connection and role.");process.exitCode=1;});
