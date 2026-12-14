import {Encrypter} from 'age-encryption';
import {Readable} from 'node:stream';
// AEA-BK-01 • GOV-01/03/04/05/09/10/11/12. Run only on the custodian's workstation.
import { execFileSync } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, stat, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { list, get } from '@vercel/blob';

const repo = 'https://github.com/anjumanearaian/anjuman-araian-faisalabad.git';
const home = join(homedir(), '.aea-recovery');
const run = (cmd,args,cwd,env={}) => execFileSync(cmd,args,{
  cwd,env:{...process.env,...env},timeout:900000,windowsHide:true,
  stdio:['ignore','pipe','pipe'],encoding:'utf8',maxBuffer:32*1024*1024
}).trim();
const save = (path,value) => writeFile(path,JSON.stringify(value,null,2),{flag:'wx',mode:0o600});
export async function digest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
// Native age validates the actual PQ recipient checksum; this is only a bounded format check.
export function recipientKind(value) {
  if(typeof value !== 'string') throw Error('recipient format');
  if(/^age1[a-z0-9]{58}$/.test(value)) return 'classic';
  if(/^age1pq1[023456789acdefghjklmnpqrstuvwxyz]{1000,3000}$/.test(value)) return 'pq';
  throw Error('recipient format');
}
export function validate(c) {
  recipientKind(c.recipient);
  if(!/^prj_[\w-]+$/.test(c.project)
    || !/^team_[\w-]+$/.test(c.team) || !c.vercelToken || !c.pgService
    || !(c.blobToken || c.blobAbsentVerified === true)) throw Error('configuration');
}
export async function blobs(dir,token,sdk={list,get}) {
  const files=[];
  let cursor;
  do {
    const page=await sdk.list({token,cursor,limit:100});
    for(const b of page.blobs) {
      const file='object-'+files.length;
      const result=await sdk.get(b.url,{access:'public',token,useCache:false});
      if(!result?.stream || result.statusCode!==200) throw Error('blob');
      const path=join(dir,file);
      await pipeline(result.stream,createWriteStream(path,{flags:'wx',mode:0o600}));
      if((await stat(path)).size!==b.size) throw Error('short read');
      files.push({file,url:b.url,path:b.pathname,size:b.size,type:result.blob.contentType,sha256:await digest(path)});
    }
    if(page.hasMore && (!page.cursor || page.cursor===cursor)) throw Error('pagination');
    cursor=page.hasMore?page.cursor:undefined;
  } while(cursor);
  await save(join(dir,'objects.json'),files);
  return files.length;
}
export async function protect(dir,dest,recipient) {
  const archive=join(dir,'snapshot.tar');
  run('tar',['-cf',archive,'-C',join(dir,'data'),'.'],dir);
  if(recipientKind(recipient)==='pq') {
    // Existing private work area; do not log native stderr or fall back to a weaker key.
    const nativeOutput=join(dir,'snapshot.native.age');
    run('age',['--encrypt','--recipient',recipient,'--output',nativeOutput,archive],dir);
    await pipeline(createReadStream(nativeOutput),createWriteStream(dest,{flags:'wx',mode:0o600}));
  } else {
    const enc=new Encrypter();
    enc.addRecipient(recipient);
    const stream=await enc.encrypt(Readable.toWeb(createReadStream(archive)));
    await pipeline(stream,createWriteStream(dest,{flags:'wx',mode:0o600}));
  }
  if(!(await stat(dest)).size) throw Error('empty');
  return digest(dest);
}

// AEA-BK-01 / GOV-05/09/11. Fail closed on missing SELECT or RLS visibility.
export const publicScopeQuery = `WITH tables AS MATERIALIZED (
  SELECT c.oid,c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p')
), sequences AS MATERIALIZED (
  SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='S'
)
SELECT json_build_object(
  'tables',(SELECT count(*) FROM tables),
  'member',EXISTS(SELECT 1 FROM tables WHERE relname='Member'),
  'storedFile',EXISTS(SELECT 1 FROM tables WHERE relname='StoredFile'),
  'missingTableRead',(SELECT count(*) FROM tables WHERE NOT has_table_privilege(oid,'SELECT')),
  'missingSequenceRead',(SELECT count(*) FROM sequences WHERE NOT has_sequence_privilege(oid,'SELECT')),
  'missingRlsAccess',(SELECT count(*) FROM tables t WHERE row_security_active(t.oid)
    AND (NOT EXISTS(SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=t.relname
      AND p.permissive='PERMISSIVE' AND p.cmd IN ('SELECT','ALL')
      AND current_user::name=ANY(p.roles) AND p.qual='true')
      OR EXISTS(SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=t.relname
      AND p.permissive='RESTRICTIVE' AND p.cmd IN ('SELECT','ALL')))),
  'restrictedScope',NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
)`;
export const managedScopeQuery = `SELECT json_build_object('auth',auth_users,'buckets',storage_buckets,'objects',storage_objects) FROM aea_recovery.managed_scope`;
export function validateDatabaseScope(info,managed) {
  if(!info.member || !info.storedFile || !Number.isInteger(info.tables) || info.tables<41
    || info.missingTableRead!==0 || info.missingSequenceRead!==0 || info.missingRlsAccess!==0
    || info.restrictedScope!==true) throw Error('public scope or backup role changed');
  if(managed.auth!==0 || managed.buckets!==0 || managed.objects!==0) throw Error('managed scope changed');
}
export function databaseDumpArgs(service) {
  return ['-w','-d','service='+service,'-Fc','--schema=public','--enable-row-security','--inserts','--lock-wait-timeout=30s','-f','database.dump'];
}
async function main() {
  let stage='settings',work,locked=false;
  const lock=join(home,'running');
  try {
    const c=JSON.parse(await readFile(join(home,'settings.json'),'utf8'));
    validate(c);
    if(recipientKind(c.recipient)==='pq') {
      stage='native age compatibility';
      const version=run('age',['--version'],home);
      const match=/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);
      if(!match || Number(match[1])!==1 || Number(match[2])<4) throw Error('age 1.4+ required');
    }
    const out=resolve(c.destination);
    const id=new Date().toISOString().replace(/[:.]/g,'-');
    const reason=process.argv[2]==='weekly'?'weekly':'pre-update';
    stage='lock or disk';
    await mkdir(lock); locked=true;
    if((await readFile(join(out,'AEA-DESTINATION.txt'),'utf8')).trim()!=='AEA-BK-01') throw Error('wrong volume');
    work=await mkdtemp(join(home,'work-'));
    const dir=join(work,'data');
    await mkdir(dir,{mode:0o700});
    stage='database';
    const pg={PGSERVICE:c.pgService,PGOPTIONS:'-c default_transaction_read_only=on',PGCONNECT_TIMEOUT:'30',PGSSLMODE:'verify-full'};
    const publicInfo=JSON.parse(run('psql',['-XAtw','-d','service='+c.pgService,'-v','ON_ERROR_STOP=1','-c',publicScopeQuery],dir,pg));
    stage='managed scope count-only verification';
    const managed=JSON.parse(run('psql',['-XAtw','-d','service='+c.pgService,'-v','ON_ERROR_STOP=1','-c',managedScopeQuery],dir,pg));
    validateDatabaseScope(publicInfo,managed);
    const info={...publicInfo,...managed};
    stage='database dump';
    run('pg_dump',databaseDumpArgs(c.pgService),dir,pg);
    const toc=run('pg_restore',['--list','database.dump'],dir);
    if(!toc.includes('TABLE DATA public Member') || !toc.includes('TABLE DATA public StoredFile')) throw Error('database scope');
    stage='source';
    const mirror=join(work,'source.git');
    run('git',['clone','--mirror',repo,mirror],work);
    const git=(...args)=>run('git',args,mirror);
    const head=git('rev-parse','refs/heads/main');
    git('bundle','create',join(dir,'source.bundle'),'--all');
    git('bundle','verify',join(dir,'source.bundle'));
    stage='deployment settings';
    const r=await fetch('https://api.vercel.com/v9/projects/'+c.project+'?teamId='+c.team,
      {headers:{Authorization:'Bearer '+c.vercelToken},signal:AbortSignal.timeout(30000),redirect:'error'});
    if(!r.ok) throw Error('project');
    const p=await r.json();
    const deployed=p.targets?.production?.meta?.githubCommitSha || p.targets?.production?.gitSource?.sha;
    if(p.id!==c.project || p.accountId!==c.team || !/^[a-f0-9]{40}$/.test(deployed)) throw Error('production');
    git('cat-file','-e',deployed+'^{commit}');
    const fields=['id','name','framework','buildCommand','installCommand','outputDirectory','rootDirectory','nodeVersion','regions','serverlessFunctionRegion','devCommand','link'];
    await save(join(dir,'project.json'),{...Object.fromEntries(fields.map(k=>[k,p[k]])),deployed,
      aliases:p.targets.production.alias,environmentNames:(p.env||[]).map(e=>e.key)});
    stage='public uploads';
    const count=c.blobToken?await blobs(dir,c.blobToken):'no store declared by operator';
    stage='manifest';
    const hashes={};
    for(const file of ['database.dump','source.bundle','project.json',...(c.blobToken?['objects.json']:[])])
      hashes[file]=await digest(join(dir,file));
    await save(join(dir,'manifest.json'),{id,reason,info,head,deployed,count,hashes});
    stage='encryption';
    const path=join(out,id+'-'+reason+'.tar.age');
    const sha256=await protect(work,path+'.partial',c.recipient);
    await rename(path+'.partial',path);
    await save(path+'.json',{id,reason,head,deployed,count,sha256,finished:new Date().toISOString(),restoreTest:'pending'});
    console.log('Archive saved. Check receipt and restore test before release.',path);
  } catch {
    console.error('Backup failed at '+stage+'. Stop release. No credentials logged.');
    process.exitCode=1;
  } finally {
    if(work) await rm(work,{recursive:true,force:true});
    if(locked) await rm(lock,{recursive:true});
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  main().catch(()=>{console.error('Check private staging and lock before retry.'); process.exitCode=1;});
