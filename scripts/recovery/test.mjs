// GOV-05/09/11. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {blobs,digest,protect,validate,validateDatabaseScope,databaseDumpArgs,publicScopeQuery,managedScopeQuery,recipientKind,validateVercelSnapshot,assertSnapshotHead} from './backup.mjs';
async function fixture(t){
  const d=await mkdtemp(join(tmpdir(),'aea-'));
  t.after(()=>rm(d,{force:true,recursive:true}));
  return d;
}
test('require explicit store configuration',()=>{
  const c={recipient:'age1'+'a'.repeat(58),project:'prj_test',team:'team_test',vercelToken:'fake',pgService:'test'};
  assert.throws(()=>validate(c));
  validate({...c,blobAbsentVerified:true});
});
const mock={
  list:async({cursor})=>({blobs:[{url:'test',pathname:'../../outside',size:3}],hasMore:!cursor,cursor:'next'}),
  get:async()=>({statusCode:200,stream:new Blob(['abc']).stream(),blob:{contentType:'text/plain'}})
};
test('pagination and safe object filenames',async t=>{
  const dir=await fixture(t);
  assert.equal(await blobs(dir,'fake',mock),2);
  assert.equal(await readFile(join(dir,'object-1'),'utf8'),'abc');
});
test('reject short downloads',async t=>{
  await assert.rejects(blobs(await fixture(t),'fake',{...mock,get:async()=>({statusCode:200,stream:new Blob(['a']).stream()})}),/short read/);
});
test('encrypted archive round trip and corruption detection',async t=>{
  const d=await fixture(t);
  const age=await import('age-encryption');
  const identity=await age.generateIdentity();
  const fp=await age.identityToRecipient(identity);
  validate({recipient:fp,project:'prj_test',team:'team_test',vercelToken:'fake',pgService:'test',blobToken:'test'});
  await mkdir(join(d,'data'));
  await writeFile(join(d,'data','fake.txt'),'synthetic member');
  const file=join(d,'test.age');
  const sha=await protect(d,file,fp);
  const dec=new age.Decrypter();
  dec.addIdentity(identity);
  await writeFile(join(d,'read.tar'),await dec.decrypt(new Uint8Array(await readFile(file))));
  assert.equal(execFileSync('tar',['-xOf',join(d,'read.tar'),'./fake.txt'],{encoding:'utf8'}),'synthetic member');
  await writeFile(file,'broken');
  assert.notEqual(await digest(file),sha);
});

test('encrypted isolated embedded Postgres recovery preserves records and binary attachments',async t=>{
  // GOV-05/11. No production URLs or credentials. Not a pg_restore certification.
  const {PGlite}=await import('@electric-sql/pglite');
  const age=await import('age-encryption');
  const dir=await fixture(t);
  const source=new PGlite();
  await source.exec(`CREATE TABLE member_fixture(id int PRIMARY KEY, name text);
    CREATE TABLE receipt_fixture(id int PRIMARY KEY, owner_id int REFERENCES member_fixture(id), amount numeric(12,2), attachment bytea);
    INSERT INTO member_fixture VALUES (1,'آزمائشی رکن');
    INSERT INTO receipt_fixture VALUES (11,1,2500.25,decode('000aff','hex'));`);
  const image=await source.dumpDataDir();
  await source.close();
  await mkdir(join(dir,'data'));
  await writeFile(join(dir,'data','fixture.pg'),new Uint8Array(await image.arrayBuffer()));
  const key=await age.generateIdentity();
  const archive=join(dir,'drill.age');
  const hash=await protect(dir,archive,await age.identityToRecipient(key));
  assert.equal(await digest(archive),hash);
  const encrypted=await readFile(archive);
  const bad=new age.Decrypter();
  bad.addIdentity(await age.generateIdentity());
  await assert.rejects(bad.decrypt(encrypted));
  const decrypt=new age.Decrypter();
  decrypt.addIdentity(key);
  const tar=await decrypt.decrypt(encrypted);
  const bytes=execFileSync('tar',['-xOf','-','./fixture.pg'],{input:tar,maxBuffer:128*1024*1024});
  const restored=new PGlite({loadDataDir:new Blob([bytes])});
  try {
    const result=await restored.query("SELECT name,amount::text,encode(attachment,'hex') AS bytes FROM member_fixture JOIN receipt_fixture ON member_fixture.id=owner_id");
    assert.deepEqual(result.rows,[{name:'آزمائشی رکن',amount:'2500.25',bytes:'000aff'}]);
    await assert.rejects(restored.exec('INSERT INTO receipt_fixture(id,owner_id) VALUES (12,999)'),/foreign key/i);
  } finally {await restored.close();}
});

test('restricted database scope fails closed and dump supports SELECT-only RLS policies',()=>{
  const ok={tables:41,member:true,storedFile:true,missingTableRead:0,missingSequenceRead:0,missingRlsAccess:0,restrictedScope:true};
  const empty={auth:0,buckets:0,objects:0};
  validateDatabaseScope(ok,empty);
  for(const key of ['missingTableRead','missingSequenceRead','missingRlsAccess']) assert.throws(()=>validateDatabaseScope({...ok,[key]:1},empty));
  assert.throws(()=>validateDatabaseScope({...ok,restrictedScope:false},empty));
  assert.throws(()=>validateDatabaseScope({...ok,tables:40},empty));
  assert.throws(()=>validateDatabaseScope({...ok,storedFile:false},empty));
  for(const key of ['auth','buckets','objects']) assert.throws(()=>validateDatabaseScope(ok,{...empty,[key]:1}));
  assert.throws(()=>validateDatabaseScope(ok,{}));
  const args=databaseDumpArgs('aea_backup');
  assert.ok(args.includes('--enable-row-security'));
  assert.ok(args.includes('--inserts'));
  assert.ok(args.includes('--schema=public'));
  assert.ok(!args.includes('--clean'));
  assert.match(publicScopeQuery,/row_security_active/);
  assert.match(managedScopeQuery,/aea_recovery\.managed_scope/);
  assert.doesNotMatch(managedScopeQuery,/auth\.users|storage\.objects/);
});

test('native age PQ format and real encrypted round trip',async t=>{
  assert.equal(recipientKind('age1'+'a'.repeat(58)),'classic');
  assert.throws(()=>recipientKind('age1pq1short'));
  assert.throws(()=>recipientKind('age1pq1'+'a'.repeat(2000)+'\nother'));
  if(process.env.AEA_REQUIRE_NATIVE_AGE_TEST!=='1') {t.skip('Native PQ drill requires explicitly provisioned age 1.4+');return;}
  const d=await fixture(t);
  const key=join(d,'fixture.key'),wrong=join(d,'wrong.key');
  const native=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true}).trim();
  assert.match(native('age',['--version']),/^v?1\.(?:[4-9]|[1-9][0-9]+)\./);
  native('age-keygen',['-o',key]);native('age-keygen',['-o',wrong]);
  const recipient=native('age-keygen',['-y',key]);
  assert.equal(recipientKind(recipient),'pq');
  validate({recipient,project:'prj_test',team:'team_test',vercelToken:'fake',pgService:'test',blobAbsentVerified:true});
  await mkdir(join(d,'data'));
  await writeFile(join(d,'data','fixture.txt'),'synthetic only');
  const archive=join(d,'test.age'),tar=join(d,'read.tar');
  const hash=await protect(d,archive,recipient);
  assert.equal(await digest(archive),hash);
  assert.throws(()=>native('age',['-d','-i',wrong,'-o',join(d,'wrong.tar'),archive]));
  native('age',['-d','-i',key,'-o',tar,archive]);
  assert.equal(native('tar',['-xOf',tar,'./fixture.txt']),'synthetic only');
  await assert.rejects(protect(d,join(d,'invalid.age'),'age1pq1'+'a'.repeat(2000)));
});

test('tokenless snapshot is explicit, bounded, current and bound to deployment',()=>{
  const c={recipient:'age1'+'a'.repeat(58),project:'prj_test',team:'team_test',pgService:'aea_backup',blobAbsentVerified:true,vercelSnapshotVerified:true};
  validate(c);
  assert.throws(()=>validate({...c,vercelToken:'fake'}));
  assert.throws(()=>validate({...c,blobToken:'fake'}));
  assert.throws(()=>validate({...c,blobAbsentVerified:false}));
  assert.throws(()=>validate({...c,vercelSnapshotVerified:false}));
  const now=Date.parse('2026-12-14T08:00:00Z');
  const p={id:c.project,accountId:c.team,name:'fixture',framework:'vite',nodeVersion:'22.x',regions:['iad1'],aliases:['example.test'],environmentNames:['DATABASE_URL'],deployed:'a'.repeat(40),capturedAt:new Date(now).toISOString(),blobAbsentVerified:true};
  const snapshot=validateVercelSnapshot(p,c,now);
  assert.equal(snapshot.liveVerification,false);
  assertSnapshotHead(snapshot,p.deployed);
  assert.throws(()=>assertSnapshotHead(snapshot,'b'.repeat(40)));
  for(const patch of [{id:'prj_wrong'},{accountId:'team_wrong'},{blobAbsentVerified:false},{deployed:'main'},{capturedAt:new Date(now-9*86400000).toISOString()},{capturedAt:new Date(now+600000).toISOString()},{env:{DATABASE_URL:'secret'}},{environmentNames:['DATABASE_URL=secret']},{aliases:[]},{regions:[]}]) assert.throws(()=>validateVercelSnapshot({...p,...patch},c,now));
});

test('Windows recovery location stays on E: and rejects fallback destinations',async()=>{
 const {recoveryHome,verifyWindowsDestination,windowsArchive,windowsHome}=await import('./location.mjs');
 assert.equal(recoveryHome('win32','C:\\Users\\fixture'),windowsHome);
 assert.equal(windowsHome,'E:\\Anjuman-Recovery');
 verifyWindowsDestination(windowsArchive);
 for(const bad of ['C:\\Anjuman-Backup','E:\\Other','E:\\Anjuman-Backup\\..\\Other',undefined]) assert.throws(()=>verifyWindowsDestination(bad));
});
