// GOV-04/05/09/11. Real Prisma service on a disposable local PostgreSQL fixture.
// Refuse any non-local or differently named database; no production credentials.
const assert=require("node:assert/strict");
const {PrismaClient}=require("@prisma/client");
const {readMatrimonialRates,feePolicyState,writeFeePolicy}=require("../backend/dist/lib/matrimonialFeePolicy.js");
const {matrimonialInitialFee}=require("../backend/dist/lib/matrimonialBaselinePolicy.js");
const raw=process.env.AEA_FEE_FIXTURE_URL;
if(!raw)throw Error("Explicit fee fixture URL required");
const url=new URL(raw);
if(!["localhost","127.0.0.1"].includes(url.hostname)||url.pathname!=="/matrimonial_fee_fixture"||url.port!=="5432"||url.protocol!=="postgresql:")throw Error("Refusing non-fixture database");
const db=new PrismaClient({datasources:{db:{url:raw}}});
const maker={id:"fixture-maker",name:"Synthetic maker",role:"assistant_finance_secretary"};
const checker={id:"fixture-checker",name:"Synthetic checker",role:"finance_secretary"};
const alternate={id:"fixture-alternate",name:"Synthetic alternate",role:"super_admin"};
async function run(){
 const [identity]=await db.$queryRaw`SELECT current_database() AS name`;
 assert.equal(identity.name,"matrimonial_fee_fixture");
 assert.deepEqual(await readMatrimonialRates(db),{version:"baseline-v1",member:5000,nonMember:15000,mandatoryAdvance:false,advanceStage:"office_processing"});
 assert.equal((await feePolicyState(db)).available,false);
 // Same relevant audit schema as the existing append-only migration; no real records.
 await db.$executeRaw`CREATE TABLE "MatrimonialAuditLog" (id text PRIMARY KEY DEFAULT gen_random_uuid()::text, action text NOT NULL, "actorId" text, "actorName" text, "actorRole" text, details jsonb, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP)`;
 await db.$executeRawUnsafe("CREATE FUNCTION fixture_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'append only'; END; $$");
 await db.$executeRawUnsafe('CREATE TRIGGER fixture_no_edit BEFORE UPDATE OR DELETE ON "MatrimonialAuditLog" FOR EACH ROW EXECUTE FUNCTION fixture_immutable()');
 const propose={action:"matrimonial_fee_propose",member:6000,nonMember:14000,reason:"Synthetic new rates",baseVersion:"baseline-v1",mandatoryAdvance:true,advanceStage:"document_review"};
 const result=await db.$transaction(tx=>writeFeePolicy(tx,maker,propose));
 assert.equal(result.active.member,5000);
 assert.equal(result.active.mandatoryAdvance,false);
 assert.equal(result.pending.mandatoryAdvance,true);
 assert.equal(result.pending.member,6000);
 const approve={action:"matrimonial_fee_approve",proposalId:result.pending.id,baseVersion:"baseline-v1"};
 await assert.rejects(db.$transaction(tx=>writeFeePolicy(tx,{...maker,role:"super_admin"},approve)),e=>e.status===403);
 await assert.rejects(db.$transaction(tx=>writeFeePolicy(tx,{...alternate,role:"assistant_finance_secretary"},approve)),e=>e.status===403);
 const approved=await Promise.allSettled([db.$transaction(tx=>writeFeePolicy(tx,checker,approve)),db.$transaction(tx=>writeFeePolicy(tx,alternate,approve))]);
 assert.equal(approved.filter(x=>x.status==="fulfilled").length,1);
 assert.equal(approved.filter(x=>x.status==="rejected").length,1);
 const active=await readMatrimonialRates(db);
 assert.equal(active.member,6000);
 assert.equal(active.nonMember,14000);
 assert.equal(active.mandatoryAdvance,true);
 assert.equal(active.advanceStage,"document_review");
 assert.notEqual(active.version,"baseline-v1");
 assert.equal((await feePolicyState(db)).pending,null);
 assert.equal(matrimonialInitialFee(true,3000),3000);
 assert.equal(matrimonialInitialFee(false,0),0);
 await assert.rejects(db.$transaction(tx=>writeFeePolicy(tx,maker,propose)),e=>e.status===409);
 const [counts]=await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "MatrimonialAuditLog" WHERE action='fee_policy_approved_v1'`;
 assert.equal(counts.n,1);
 await assert.rejects(db.$executeRaw`UPDATE "MatrimonialAuditLog" SET details='{}'::jsonb WHERE action='fee_policy_approved_v1'`);
 console.log("Disposable PostgreSQL: rate approval, audit immutability, concurrent approval and historical quote checks passed");
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
