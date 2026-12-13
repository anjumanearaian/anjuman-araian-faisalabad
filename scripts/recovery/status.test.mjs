// GOV-05/11. Synthetic local fixtures; no provider access or production mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assess} from './status.mjs';
async function fixture(t,age=0) {
  const home=await mkdtemp(join(tmpdir(),'aea-monitor-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const out=join(home,'archives');await mkdir(out);
  await writeFile(join(home,'settings.json'),JSON.stringify({destination:out}));
  await writeFile(join(out,'AEA-DESTINATION.txt'),'AEA-BK-01');
  const finished=new Date(Date.now()-age).toISOString();
  const name=finished.replace(/[:.]/g,'-')+'-weekly.tar.age';
  await writeFile(join(out,name),'synthetic encrypted bytes');
  await writeFile(join(out,name+'.json'),JSON.stringify({finished,sha256:createHash('sha256').update('synthetic encrypted bytes').digest('hex')}));
  return {home,out,name,finished};
}
test('healthy receipt checks hash without certifying restore',async t=>{
  const f=await fixture(t);const r=await assess(f.home);
  assert.equal(r.status,'PASS');assert.match(r.restoration,/UNVERIFIED/);
});
test('overdue receipt fails',async t=>{assert.equal((await assess((await fixture(t,9*86400000)).home)).reason,'overdue');});
test('corruption fails',async t=>{const f=await fixture(t);await writeFile(join(f.out,f.name),'changed');assert.equal((await assess(f.home)).reason,'checksum');});
test('later failure overrides older successful archive',async t=>{
  const f=await fixture(t);await writeFile(join(f.home,'runs.log'),new Date(Date.now()+10).toISOString()+' Weekly exit=1\n');
  assert.equal((await assess(f.home)).reason,'latest_run_failed');
});
test('missing private configuration fails safely',async t=>{
  const f=await fixture(t);await rm(join(f.home,'settings.json'));
  assert.deepEqual(await assess(f.home),{status:'FAIL',reason:'configuration_or_archive_unavailable'});
});
test('wrong volume marker fails',async t=>{
  const f=await fixture(t);await writeFile(join(f.out,'AEA-DESTINATION.txt'),'WRONG');
  assert.equal((await assess(f.home)).reason,'destination_marker');
});
