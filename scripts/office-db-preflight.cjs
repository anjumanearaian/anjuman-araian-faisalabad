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
// GOV-05/09: inspect existing relational integrity; no data rows or schema writes.
const primaryKeys=["AuthUser","Member","FormDraft","StoredFile","FinanceTransaction","Matrimonial","MatrimonialMatchRequest","MatrimonialConnection","MatrimonialAuditLog","MatrimonialCaseReview","MatrimonialOfficeEvidence","FamilyIntroEvent"];
const foreignKeys=[
 ["Member","authUserId","AuthUser","n"],["Member","referrerMemberId","Member","n"],
 ["FormDraft","authUserId","AuthUser","c"],["FinanceTransaction","memberId","Member","n"],
 ["FinanceTransaction","custodianId","FinanceCustodian","n"],["Matrimonial","authUserId","AuthUser","n"],
 ["MatrimonialMatchRequest","requesterAuthUserId","AuthUser","c"],["MatrimonialMatchRequest","requesterProfileId","Matrimonial","c"],["MatrimonialMatchRequest","targetProfileId","Matrimonial","c"],
 ["MatrimonialConnection","requestId","MatrimonialMatchRequest","r"],["MatrimonialConnection","requesterProfileId","Matrimonial","r"],["MatrimonialConnection","targetProfileId","Matrimonial","r"],
 ["MatrimonialCaseReview","profileId","Matrimonial","r"],["MatrimonialOfficeEvidence","profileId","Matrimonial","r"],["FamilyIntroEvent","requestId","MatrimonialMatchRequest","r"]
];
const uniqueKeys=[["FormDraft",["authUserId","formType"]],["MatrimonialMatchRequest",["requesterProfileId","targetProfileId"]],["MatrimonialConnection",["requestId"]]];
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
 const constraints=result.constraints||[],indexes=result.indexes||[];
 for(const name of primaryKeys)add("primary key "+name,constraints.some(x=>x.table_name===name&&x.kind==="p"&&x.validated===true&&x.source_column==="id"));
 for(const [name,column,target,deleteAction] of foreignKeys)add("foreign key "+name+"."+column,constraints.some(x=>x.table_name===name&&x.kind==="f"&&x.validated===true&&x.source_column===column&&x.target_schema==="public"&&x.target_table===target&&x.target_column==="id"&&x.delete_action===deleteAction));
 for(const [name,columns] of uniqueKeys)add("unique key "+name+"."+columns.join("+"),indexes.some(x=>x.table_name===name&&x.valid===true&&x.unique_index===true&&x.unconditional===true&&JSON.stringify(x.columns)===JSON.stringify(columns)));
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
   const constraints=await tx.$queryRawUnsafe("SELECT c.relname AS table_name,p.contype::text AS kind,p.convalidated AS validated,a.attname AS source_column,tn.nspname AS target_schema,tc.relname AS target_table,ta.attname AS target_column,p.confdeltype::text AS delete_action FROM pg_constraint p JOIN pg_class c ON c.oid=p.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=p.conkey[1] LEFT JOIN pg_class tc ON tc.oid=p.confrelid LEFT JOIN pg_namespace tn ON tn.oid=tc.relnamespace LEFT JOIN pg_attribute ta ON ta.attrelid=tc.oid AND ta.attnum=p.confkey[1] WHERE n.nspname='public' AND p.contype IN ('p','f') AND cardinality(p.conkey)=1");
   const indexes=await tx.$queryRawUnsafe("SELECT c.relname AS table_name,i.indisunique AS unique_index,i.indisvalid AS valid,(i.indpred IS NULL AND i.indexprs IS NULL) AS unconditional,ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum,ord) JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum WHERE k.ord<=i.indnkeyatts ORDER BY k.ord) AS columns FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND i.indisunique");
   const [migration]=await tx.$queryRawUnsafe("SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present,to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS supabase_present");
   const supabaseNames=migration.supabase_present?await tx.$queryRawUnsafe("SELECT name FROM supabase_migrations.schema_migrations ORDER BY version"):[];
   const fs=require("node:fs"),p=require("node:path"),dir=p.join(__dirname,"../backend/prisma/migrations");
   const repoNames=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(p.join(dir,e.name,"migration.sql"))).map(e=>e.name).sort();
   return {relations,cols,constraints,indexes,ledger:migration.present,history:{supabaseLedgerPresent:migration.supabase_present,repoNames,supabaseNames:supabaseNames.map(x=>x.name)}};
  });
  const report=evaluate(result);
  console.log(JSON.stringify(report,null,2));
  if(report.status!=="PASS")process.exitCode=1; // Structural check only. Never used alone as deployment approval.
 }finally{await db.$disconnect();}
}
module.exports={evaluate,tables,fields,migrationCandidates,primaryKeys,foreignKeys,uniqueKeys};
if(require.main===module)main().catch(()=>{console.error("Metadata preflight unavailable; verify the approved database connection and role.");process.exitCode=1;});
