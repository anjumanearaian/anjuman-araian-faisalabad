// AEA-BK-01 GOV-05/11. Integrity check only. Never writes to a database.
import { readFile } from 'node:fs/promises';
import {join} from 'node:path';
import {digest} from './backup.mjs';
import assert from 'node:assert/strict';
const [archive,dir]=process.argv.slice(2);
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const receipt=await json(archive+'.json');
assert.equal(await digest(archive),receipt.sha256);
if(dir){
  const m=await json(join(dir,'manifest.json'));
  assert.equal(m.id,receipt.id);
  for(const key of ['head','deployed','count']) assert.equal(m[key],receipt[key]);
  for(const name of ['database.dump',...(m.format>=2?['migrations.dump']:[]),'source.bundle','project.json',...(Number.isInteger(m.count)?['objects.json']:[])])
    assert.equal(await digest(join(dir,name)),m.hashes[name]);
  if(Number.isInteger(m.count)){
    const entries=await json(join(dir,'objects.json'));
    assert.equal(entries.length,m.count);
    for(const [i,obj] of entries.entries()){
      assert.equal(obj.file,'object-'+i);
      assert.equal(await digest(join(dir,obj.file)),obj.sha256);
    }
  }
}
console.log(dir?'Archive and internal hashes match. Restore test still required.':'Archive matches receipt. Internal files unchecked.');
