// GOV-03/04/05/09/11/14/15. Actual Express route, JWT middleware + Prisma + disposable PG.
// This must never run against a remote database. No real users, secrets or mail.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const express = require('express');
const jwt = require('jsonwebtoken');

const url = 'postgresql://postgres:synthetic_only@127.0.0.1:5432/aea068_api_qa';
assert.equal(process.env.DATABASE_URL, url);
delete process.env.POSTGRES_PRISMA_URL;
delete process.env.POSTGRES_URL;
for (const k of ['SMTP_HOST','SMTP_USER','SMTP_PASSWORD','GMAIL_USER','GMAIL_APP_PASSWORD','BLOB_READ_WRITE_TOKEN']) delete process.env[k];
process.env.JWT_SECRET = 'aea068 synthetic only not a production credential';
const pg = new Client({connectionString:url});
const revision = '2026-12-21T09:00:00.000Z';
const approval = '2026-09-01T10:00:00.000Z';
const ids = {};
const q = (sql, args=[]) => pg.query(sql,args);
const snapshot = async (table) => (await q('SELECT to_jsonb(t) AS row FROM "'+table+'" t ORDER BY id')).rows;
const noChange = async (fn) => {
  const a = await Promise.all(['Member','PaymentSubmission','FinanceTransaction','StoredFile','MemberAuditLog'].map(snapshot));
  await fn();
  const b = await Promise.all(['Member','PaymentSubmission','FinanceTransaction','StoredFile','MemberAuditLog'].map(snapshot));
  assert.deepEqual(b,a);
};
let listener, prisma;
async function run(){
 await pg.connect();
 const db = await q('SELECT current_database() db, inet_server_addr()::text host');
 assert.equal(db.rows[0].db,'aea068_api_qa');
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 // Docker publishes a loopback host port, but PostgreSQL sees its own private container address.
 assert.match(db.rows[0].host,/^(127\.0\.0\.1|172\.(1[6-9]|2[0-9]|3[01])\.\d+\.\d+)\/32$/);
 assert.equal((await q("SELECT count(*)::int n FROM pg_tables WHERE schemaname='public'")).rows[0].n,0);
 await q('CREATE TABLE "Admin" (id text PRIMARY KEY, username text NOT NULL, role text NOT NULL)');
 await q(require('node:fs').readFileSync(require('node:path').join(__dirname,'../backend/prisma/migrations/20261225090000_office_access/migration.sql'),'utf8'));
 await q('CREATE TABLE "Member" (id text PRIMARY KEY,status text NOT NULL,"paymentStatus" text NOT NULL,"isArchived" boolean NOT NULL DEFAULT false,"memberNo" text NOT NULL,email text,"membershipType" text NOT NULL,cnic text NOT NULL,phone text NOT NULL,"fullName" text NOT NULL,"paymentProofUrl" text,"cnicFrontUrl" text,"cnicBackUrl" text,"approvedAt" timestamp,"updatedAt" timestamp NOT NULL)');
 await q('CREATE TABLE "MemberAuditLog" (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"memberId" text NOT NULL,action text NOT NULL,"actorAdminId" text,"actorName" text,"actorRole" text,reason text,"beforeData" jsonb,"afterData" jsonb,"createdAt" timestamp NOT NULL DEFAULT now())');
 await q('CREATE TABLE "PaymentSubmission" (id text PRIMARY KEY,"sourceType" text,"sourceRecordId" text,status text,"financeTransactionId" text)');
 await q('CREATE TABLE "FinanceTransaction" (id text PRIMARY KEY,"memberId" text,category text,"receiptNo" text,amount numeric)');
 // Which receipts belong to a membership now comes from the approved fee list in site settings (empty here = fixed categories).
 await q('CREATE TABLE "SiteSettings" (id text PRIMARY KEY,"membershipTiers" jsonb)');
 await q('CREATE TABLE "StoredFile" (id text PRIMARY KEY,data bytea)');
 await q('CREATE TABLE "Business" (id text PRIMARY KEY,"paymentStatus" text)');
 await q('CREATE TABLE "Matrimonial" (id text PRIMARY KEY,"paymentStatus" text)');
 for (const role of ['super_admin','admin','welfare_manager']) {
   ids[role]=randomUUID(); await q('INSERT INTO "Admin" VALUES ($1,$2,$3)',[ids[role],role,role]);
 }
 let n=0;
 async function fixture(name, opts={}){
   const id=randomUUID(), cnic='00000-'+String(++n).padStart(7,'0')+'-1';
   ids[name]=id;
   const memberNo='SYN-QA-'+n, fullName='Synthetic '+name;
   await q('INSERT INTO "Member" (id,status,"paymentStatus","memberNo","membershipType",cnic,phone,"fullName","paymentProofUrl","cnicFrontUrl","cnicBackUrl","updatedAt","isArchived") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',[id,'pending','submitted',memberNo,'life',cnic,'synthetic-'+n,fullName,'proof-'+n,'front-'+n,opts.noDoc?null:'back-'+n,revision,!!opts.archived]);
   if(!opts.noHistory) await q('INSERT INTO "MemberAuditLog" ("memberId",action,"beforeData") VALUES ($1,$2,$3)',[id,'updated',{status:'approved',paymentStatus:'recorded',memberNo,membershipType:'life',cnic:opts.otherValid?'99999-9999999-9':opts.incomplete?'IMPORT-OLD':cnic,fullName:opts.wrongName?'Other synthetic':fullName,approvedAt:approval}]);
   if(opts.payment) await q('INSERT INTO "PaymentSubmission" VALUES ($1,$2,$3,$4,$5)',[randomUUID(),'membership',id,opts.payment,opts.linked?'ledger-synthetic':null]);
   if(opts.finance) await q('INSERT INTO "FinanceTransaction" VALUES ($1,$2,$3,$4,$5)',[randomUUID(),id,'Life Membership Fee','synthetic-receipt',500]);
   if(opts.duplicate) await q('INSERT INTO "Member" (id,status,"paymentStatus","memberNo","membershipType",cnic,phone,"fullName","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),'pending','pending',memberNo+'.','life','different','different','Different synthetic',revision]);
 }
 await fixture('exact',{payment:'rejected'});
 await fixture('legacy',{incomplete:true,payment:'rejected'});
 await fixture('no-history',{noHistory:true});
 await fixture('other-valid',{otherValid:true});
 await fixture('no-doc',{incomplete:true,noDoc:true});
 await fixture('wrong-name',{incomplete:true,wrongName:true});
 await fixture('finance',{incomplete:true,finance:true});
 await fixture('active',{incomplete:true,payment:'pending'});
 await fixture('linked',{incomplete:true,payment:'rejected',linked:true});
 await fixture('duplicate',{incomplete:true,duplicate:true});
 await fixture('archive',{incomplete:true,archived:true});
 await fixture('concurrent',{incomplete:true});
 await fixture('approved-baseline',{noHistory:true});
 await q(`UPDATE "Member" SET status='approved', "paymentStatus"='recorded' WHERE id=$1`,[ids['approved-baseline']]);
 await q('INSERT INTO "StoredFile" VALUES ($1,$2)',[randomUUID(),Buffer.from('synthetic document')]);
 prisma=require('../backend/dist/lib/prisma.js').default;
 const app=express(); app.use(express.json()); app.use('/api/members',require('../backend/dist/routes/members.js').default);
 listener=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const base='http://127.0.0.1:'+listener.address().port+'/api/members/';
 const token=(role,id=ids[role])=>jwt.sign({id,role},process.env.JWT_SECRET,{expiresIn:'10m'});
 const body={confirmedHistorical:true,confirmedStatusCorrection:true,historicalReference:'Synthetic paper register 123',reason:'Synthetic office review only',expectedUpdatedAt:revision};
 const legacy={...body,confirmedLegacyIdentity:true,identityReviewReference:'Synthetic both document check'};
 async function request(name,data=body,bearer=token('super_admin')) {
   const headers={'Content-Type':'application/json'};
   if(bearer) headers.Authorization='Bearer '+bearer;
   const r=await fetch(base+ids[name]+'/historical-reactivation',{method:'POST',headers,body:JSON.stringify(data)});
   return {status:r.status,data:await r.json()};
 }
 async function denied(name,data,status,bearer){await noChange(async()=>assert.equal((await request(name,data,bearer)).status,status,name));}
 // Historical register is readable before migration and exposes actual prior legacy rows without mutating records.
 async function register(bearer){const headers=bearer?{Authorization:'Bearer '+bearer}:{};const response=await fetch(base+'historical-payment-register',{headers});return {status:response.status,data:await response.json()};}
 await noChange(async()=>{
   for(const [bearer,expected] of [[null,401],[token('admin'),403],[token('welfare_manager'),403]])assert.equal((await register(bearer)).status,expected);
   const result=await register(token('super_admin'));assert.equal(result.status,200);
   const byId=new Map(result.data.rows.map(row=>[row.id,row]));
   assert.equal(byId.get(ids.legacy).status,'pending');
   assert.equal(byId.get(ids['approved-baseline']).paymentStatus,'recorded');
   assert.ok(!byId.has(ids['no-history']));assert.ok(!byId.has(ids.archive));
 });
 await denied('legacy',legacy,503);
 await q(fs.readFileSync('backend/prisma/migrations/20261220113000_legacy_incomplete_identity_recovery/migration.sql','utf8'));
 for(const table of ['Member','Business','Matrimonial']) await q('CREATE TRIGGER fixture_guard BEFORE UPDATE OF "paymentStatus" ON "'+table+'" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission()');
 await denied('legacy',legacy,401,null);
 await denied('legacy',legacy,403,token('admin'));
 await denied('legacy',legacy,403,token('welfare_manager'));
 await denied('legacy',legacy,403,token('super_admin',ids.admin));
 await denied('legacy',{...legacy,confirmedHistorical:false},400);
 await denied('legacy',{...legacy,identityReviewReference:undefined},400);
 await denied('legacy',body,409);
 await denied('legacy',{...legacy,expectedUpdatedAt:'2026-12-20T09:00:00.000Z'},409);
 for(const name of ['no-history','other-valid','no-doc','wrong-name','finance','active','linked','duplicate','archive']) await denied(name,legacy,409);
 const financial=await Promise.all(['PaymentSubmission','FinanceTransaction','StoredFile'].map(snapshot));
 async function recovered(name,input) {
   const before=(await q('SELECT * FROM "Member" WHERE id=$1',[ids[name]])).rows[0];
   const r=await request(name,input); assert.equal(r.status,200,JSON.stringify(r)); assert.equal(r.data.changed,true);
   const after=(await q('SELECT * FROM "Member" WHERE id=$1',[ids[name]])).rows[0];
   assert.equal(after.status,'approved');assert.equal(after.paymentStatus,'recorded');assert.equal(after.approvedAt.toISOString(),approval);
   for(const k of Object.keys(before).filter(k=>!['status','paymentStatus','approvedAt','updatedAt'].includes(k))) assert.deepEqual(after[k],before[k],k);
   assert.equal((await q('SELECT count(*)::int n FROM "MemberAuditLog" WHERE "memberId"=$1 AND action<>$2',[ids[name],'updated'])).rows[0].n,3);
   await noChange(async()=>{const r=await request(name,input);assert.equal(r.status,200);assert.equal(r.data.changed,false)});
 }
 await recovered('exact',body);
 await recovered('legacy',legacy);
 const results=await Promise.all([request('concurrent',legacy),request('concurrent',legacy)]);
 assert.equal(results.filter(r=>r.status===200&&r.data.changed===true).length,1);
 assert.ok(results.every(r=>r.status===200||r.status===409));
 assert.equal((await q('SELECT count(*)::int n FROM "MemberAuditLog" WHERE "memberId"=$1 AND action<>$2',[ids.concurrent,'updated'])).rows[0].n,3);
 assert.deepEqual(await Promise.all(['PaymentSubmission','FinanceTransaction','StoredFile'].map(snapshot)),financial);
 console.log('ACTUAL HTTP / JWT / PRISMA / POSTGRES HISTORICAL RECOVERY TESTS PASSED');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(listener)await new Promise(resolve=>listener.close(resolve)); if(prisma)await prisma.$disconnect(); await pg.end();});
