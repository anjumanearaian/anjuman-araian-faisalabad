// GOV-05/09/11: metadata-only database preflight. No DDL, writes or personal rows.
// Requires an explicitly supplied DATABASE_URL for the approved test environment.
const tables=["Admin","AuthUser","Member","FormDraft","StoredFile","Matrimonial","MatrimonialMatchRequest","MatrimonialAuditLog","MatrimonialCaseReview","MatrimonialOfficeEvidence","FamilyIntroEvent","MatrimonialConnection","FinanceTransaction","MatrimonialManagerSetting"];
const fields={Matrimonial:["candidateConsent","candidateConsentAt","applicationSource","relationToCandidate","isActive","privacyData"],MatrimonialMatchRequest:["photoAccessStatus","contactAccessStatus","privateIntro"],MatrimonialAuditLog:["details","createdAt"]};
function evaluate(result){
 const checks=[];
 const add=(check,pass)=>checks.push({check,pass:pass===true});
 add("Prisma migration ledger exists",result.ledger===true);
 for(const name of tables){
  const row=result.relations.find(x=>x.name===name);
  add("table "+name,!!row);
  if(row)add("restricted "+name,row.rls===true&&row.anon_access===false&&row.authenticated_access===false);
 }
 for(const [name,columns] of Object.entries(fields))for(const column of columns)add(name+"."+column,result.cols.some(c=>c.table_name===name&&c.column_name===column));
 return {status:checks.every(x=>x.pass)?"PASS":"FAIL",checks,scope:"Schema metadata and direct table/column grants only; migration ledger presence does not establish migration history or runtime authorization."};
}
async function main(){
 if(!process.env.DATABASE_URL||process.env.AEA_SCHEMA_PREFLIGHT!=="metadata-only")throw Error("Explicit metadata-only preflight authorization required.");
 const {PrismaClient}=require("@prisma/client");
 const db=new PrismaClient();
 try{
  const result=await db.$transaction(async tx=>{
   await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
   const roles=await tx.$queryRawUnsafe("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')");
   if(roles.length!==2)throw Error("Expected restricted database roles unavailable.");
   const relations=await tx.$queryRawUnsafe("SELECT c.relname AS name,c.relrowsecurity AS rls,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') AS anon_access,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') AS authenticated_access FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'");
   const cols=await tx.$queryRawUnsafe("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'");
   const [migration]=await tx.$queryRawUnsafe("SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present");
   return {relations,cols,ledger:migration.present};
  });
  const report=evaluate(result);
  console.log(JSON.stringify(report,null,2));
  if(report.status!=="PASS")process.exitCode=1;
 }finally{await db.$disconnect();}
}
module.exports={evaluate,tables,fields};
if(require.main===module)main().catch(()=>{console.error("Metadata preflight unavailable; verify the approved database connection and role.");process.exitCode=1;});
