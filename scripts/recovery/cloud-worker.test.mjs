import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {requirePrivateWorker,workerSettings,verifyOutput,PRIVATE_REPO} from './cloud-worker.mjs';
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:PRIVATE_REPO,AEA_WORKER_TOKEN:'fixture',RUNNER_OS:'Linux'};
const reply=(privateValue,visibility,full_name=PRIVATE_REPO)=>async()=>({ok:true,json:async()=>({private:privateValue,visibility,full_name})});
test('private worker verified, public or wrong repository denied',async()=>{
  await requirePrivateWorker(env,reply(true,'private'));
  await assert.rejects(requirePrivateWorker(env,reply(false,'public')));
  await assert.rejects(requirePrivateWorker(env,reply(true,'internal')));
  await assert.rejects(requirePrivateWorker(env,reply(true,'private','other/repo')));
  await assert.rejects(requirePrivateWorker({...env,GITHUB_REPOSITORY:'other/repo'},reply(true,'private')));
  await assert.rejects(requirePrivateWorker({...env,AEA_WORKER_TOKEN:''},reply(true,'private')));
});
test('settings restrict project and disallow overriding paths/service',()=>{
  const good={project:'prj_V4tbK3RuhC6HvyROG27AnmRLMRgq',team:'team_XwplSk9vgb7ZXntfxlubtzLd',recipient:'fixture'};
  assert.equal(workerSettings(JSON.stringify(good),'/private').pgService,'aea_backup');
  assert.throws(()=>workerSettings(JSON.stringify({...good,pgService:'postgres'}),'/private'));
  assert.throws(()=>workerSettings(JSON.stringify({...good,project:'wrong'}),'/private'));
});
test('only matching encrypted archive and pending restore receipt accepted',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aea-test-'));
 try{
  const name='2026-12-20T12-00-00-000Z-pre-update.tar.age';
  const content='age-encryption.org/v1\nsynthetic ciphertext fixture';
  await writeFile(join(dir,'AEA-DESTINATION.txt'),'AEA-BK-01');
  await writeFile(join(dir,name),content);
  const receipt={sha256:createHash('sha256').update(content).digest('hex'),deployed:'a'.repeat(40),restoreTest:'pending',metadataSource:'live-api'};
  await writeFile(join(dir,name+'.json'),JSON.stringify(receipt));
  assert.equal((await verifyOutput(dir)).length,2);
  await writeFile(join(dir,name),'tampered');
  await assert.rejects(verifyOutput(dir));
  await writeFile(join(dir,name),content);
  await writeFile(join(dir,'database.dump'),'plaintext');
  await assert.rejects(verifyOutput(dir));
 }finally{await rm(dir,{recursive:true,force:true});}
});
