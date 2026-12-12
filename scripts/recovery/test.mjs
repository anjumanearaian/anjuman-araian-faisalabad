// GOV-05/09/11. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {blobs,digest,protect,validate} from './backup.mjs';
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
