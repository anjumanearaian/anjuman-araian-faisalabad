// GOV-05/09/11: metadata-only database preflight. No DDL, writes or personal rows.
// Requires an explicitly supplied DATABASE_URL for the approved test environment.
const tables=["Admin","AuthUser","Member","FormDraft","StoredFile","Matrimonial","MatrimonialMatchRequest","MatrimonialAuditLog","MatrimonialCaseReview","MatrimonialOfficeEvidence","FamilyIntroEvent","MatrimonialConnection","FinanceTransaction","MatrimonialManagerSetting"];
const fields={Matrimonial:["candidateConsent","candidateConsentAt","applicationSource","relationToCandidate","isActive","privacyData"],MatrimonialMatchRequest:["photoAccessStatus","contactAccessStatus","privateIntro"],MatrimonialAuditLog:["details","createdAt"]};
// Match by name only for investigation. A name match is never proof that SQL ran.
function migrationCandidates(repoNames,ledgerNames){
 const canonical=name=>String(name||"").replace(/^\d+_/,"");
 const observed=new Set(ledgerNames.map(canonical));
 return repoNames.map(name=>({name,status:observed.has(canonical(name))?"NAME_MATCH_ONLY":"RECONCILIATION_REQUIRED"}));
}
function evaluate(result){
 const checks=[];
 const add=(check,pass)=>checks.push({check,pass:pass===true});
 const history=result.history||{};
 const candidates=migrationCandidates(history.repoNames||[],history.supabaseNames||[]);
 const structuralHistoryPresent=result.ledger===true||history.supabaseLedgerPresent===true;
 add("At least one migration ledger exists",structuralHistoryPresent);
 // Expose provider ledger existence without treating Prisma as the only authority.
 const migrationHistory={prismaLedgerPresent:result.ledger===true,supabaseLedgerPresent:history.supabaseLedgerPresent===true,supabaseVersionCount:(history.supabaseNames||[]).length,candidates};
 for(const name of tables){
  const row=result.relations.find(x=>x.name===name);
  add("table "+name,!!row);
  if(row)add("restricted "+name,row.rls===true&&row.anon_access===false&&row.authenticated_access===false);
 }
 for(const [name,columns] of Object.entries(fields))for(const column of columns)add(name+"."+column,result.cols.some(c=>c.table_name===name&&c.column_name===column));
 return {status:checks.every(x=>x.pass)?"PASS":"FAIL",releaseStatus:"NOT_READY_UNTIL_INDEPENDENT_MIGRATION_RECONCILIATION",checks,migrationHistory,scope:"Schema metadata and direct table/column grants only; migration ledger presence does not establish migration history or runtime authorization."};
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
   const [migration]=await tx.$queryRawUnsafe("SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present,to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS supabase_present");
   const supabaseNames=migration.supabase_present?await tx.$queryRawUnsafe("SELECT name FROM supabase_migrations.schema_migrations ORDER BY version"):[];
   const fs=require("node:fs"),p=require("node:path"),dir=p.join(__dirname,"../backend/prisma/migrations");
   const repoNames=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(p.join(dir,e.name,"migration.sql"))).map(e=>e.name).sort();
   return {relations,cols,ledger:migration.present,history:{supabaseLedgerPresent:migration.supabase_present,repoNames,supabaseNames:supabaseNames.map(x=>x.name)}};
  });
  const report=evaluate(result);
  console.log(JSON.stringify(report,null,2));
  if(report.status!=="PASS")process.exitCode=1; // Structural check only. Never used alone as deployment approval.
 }finally{await db.$disconnect();}
}
module.exports={evaluate,tables,fields,migrationCandidates};
if(require.main===module)main().catch(()=>{console.error("Metadata preflight unavailable; verify the approved database connection and role.");process.exitCode=1;});
