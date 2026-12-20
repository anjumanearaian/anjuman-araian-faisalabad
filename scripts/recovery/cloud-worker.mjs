// AEA-BK-02 / GOV-01/05/09/10/11/12; private Linux worker only.
// The existing maintained backup engine still performs all scope and encryption checks.
import { mkdtemp, mkdir, writeFile, readdir, readFile, lstat, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

export const PRIVATE_REPO = 'anjumanearaian/anjuman-private-recovery';
export async function requirePrivateWorker(env, request = fetch) {
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REPOSITORY !== PRIVATE_REPO ||
      !env.AEA_WORKER_TOKEN || env.RUNNER_OS !== 'Linux') throw Error('private worker required');
  const r = await request('https://api.github.com/repos/' + PRIVATE_REPO, {
    headers: {Authorization: 'Bearer ' + env.AEA_WORKER_TOKEN, Accept:'application/vnd.github+json'},
    redirect:'error', signal:AbortSignal.timeout(15000)
  });
  if (!r.ok) throw Error('worker repository check failed');
  const repo = await r.json();
  if (repo.full_name !== PRIVATE_REPO || repo.private !== true || repo.visibility !== 'private')
    throw Error('private worker required');
}
export function workerSettings(raw, destination) {
  const input = JSON.parse(raw || '{}');
  const allowed = ['recipient','project','team','vercelToken','blobToken','blobAbsentVerified'];
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !allowed.includes(k)) ||
      input.project !== 'prj_V4tbK3RuhC6HvyROG27AnmRLMRgq' ||
      input.team !== 'team_XwplSk9vgb7ZXntfxlubtzLd') throw Error('worker configuration');
  return {...input, destination, pgService:'aea_backup'};
}
async function sha(path) {
  const hash=createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
export async function verifyOutput(dir) {
  const names = await readdir(dir);
  const archive = names.filter(n => /^\d{4}-\d{2}-\d{2}T[\dZ-]+-(weekly|pre-update)\.tar\.age$/.test(n));
  if (archive.length !== 1 || names.length !== 3 || !names.includes('AEA-DESTINATION.txt') ||
      !names.includes(archive[0]+'.json')) throw Error('invalid archive set');
  const file=join(dir,archive[0]), meta=JSON.parse(await readFile(file+'.json','utf8'));
  const info=await lstat(file), receipt=await lstat(file+'.json');
  if(!info.isFile()||!receipt.isFile())throw Error('invalid archive entry');
  const header=Buffer.alloc(22), fd=await open(file,'r');
  try {await fd.read(header,0,header.length,0);} finally{await fd.close();}
  if(header.toString()!=='age-encryption.org/v1\n')throw Error('missing age header');
  if (!info.size || meta.sha256!==await sha(file) ||
       meta.restoreTest!=='pending' || meta.metadataSource!=='live-api' ||
       !/^[a-f0-9]{40}$/.test(meta.deployed)) throw Error('invalid receipt');
  return [file,file+'.json'];
}
async function main() {
  let root;
  try {
    const env=process.env;
    await requirePrivateWorker(env);
    if (!env.AEA_PG_SERVICE || !env.AEA_PG_PASS || !env.AEA_PG_CA || !env.RUNNER_TEMP)
      throw Error('worker credentials missing');
    root=await mkdtemp(join(tmpdir(),'aea-online-'));
    const home=join(root,'home'), config=join(home,'.aea-recovery'), dest=join(root,'archive');
    await mkdir(home,{mode:0o700}); await mkdir(config,{mode:0o700}); await mkdir(dest,{mode:0o700});
    const settings=workerSettings(env.AEA_BACKUP_SETTINGS,dest);
    const save=(p,v)=>writeFile(p,v,{mode:0o600,flag:'wx'});
    await save(join(config,'settings.json'),JSON.stringify(settings));
    await save(join(config,'pg_service.conf'),env.AEA_PG_SERVICE);
    await save(join(config,'pgpass.conf'),env.AEA_PG_PASS);
    await save(join(config,'root.crt'),env.AEA_PG_CA);
    await save(join(dest,'AEA-DESTINATION.txt'),'AEA-BK-01\n');
    // Never inherit secrets unrelated to the backup engine; libpq reads private files.
    const safeEnv={PATH:env.PATH,HOME:home,LANG:'C.UTF-8',
      PGSERVICEFILE:join(config,'pg_service.conf'),PGPASSFILE:join(config,'pgpass.conf'),
      PGSSLROOTCERT:join(config,'root.crt'),PGSSLMODE:'verify-full',PGOPTIONS:'-c default_transaction_read_only=on'};
    const kit=dirname(fileURLToPath(import.meta.url));
    const result=spawnSync(process.execPath,[join(kit,'backup.mjs'),env.GITHUB_EVENT_NAME==='schedule'?'weekly':'pre-update'],
      {env:safeEnv,stdio:'ignore',timeout:3600000});
    if (result.status!==0) throw Error('backup engine failed');
    const files=await verifyOutput(dest);
    await requirePrivateWorker(env);
    const output=join(resolve(env.RUNNER_TEMP),'aea-encrypted-output');
    await mkdir(output,{mode:0o700});
    // Copy only the verified ciphertext and receipt; never upload the staging directory.
    const {copyFile,constants}=await import('node:fs/promises');
    for (const file of files) await copyFile(file,join(output,file.split('/').at(-1)),constants.COPYFILE_EXCL);
    console.log('Encrypted archive and receipt prepared; independent restore verification remains pending.');
  } catch { console.error('Online backup failed. No archive is certified; review configuration and recovery evidence.'); process.exitCode=1; }
  finally { if(root) await rm(root,{recursive:true,force:true}); }
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await main();
