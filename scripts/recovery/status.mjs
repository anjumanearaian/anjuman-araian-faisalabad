// AEA-BK-01 GOV-05/09/10/11/12. Read-only monitoring; never certifies restoration.
import {readFile,readdir,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {recoveryHome,verifyWindowsDestination} from './location.mjs';
import {join,resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function assess(home,now=Date.now()) {
  try {
    const settings=JSON.parse(await readFile(join(home,'settings.json'),'utf8'));
    if(process.platform==='win32' && home===recoveryHome()) verifyWindowsDestination(settings.destination);
    const destination=resolve(settings.destination);
    if((await readFile(join(destination,'AEA-DESTINATION.txt'),'utf8')).trim()!=='AEA-BK-01')
      return {status:'FAIL',reason:'destination_marker'};
    const names=(await readdir(destination)).filter(n=>/^\d{4}-.*-(weekly|pre-update)\.tar\.age\.json$/.test(n)).sort();
    if(!names.length)return {status:'FAIL',reason:'no_receipt'};
    const receipt=JSON.parse(await readFile(join(destination,names.at(-1)),'utf8'));
    const finished=Date.parse(receipt.finished);
    if(!Number.isFinite(finished)||finished>now+300000)return {status:'FAIL',reason:'invalid_timestamp'};
    if(now-finished>8*86400000)return {status:'FAIL',reason:'overdue'};
    const log=await readFile(join(home,'runs.log'),'utf8').catch(()=> '');
    const last=log.trim().split(/\r?\n/).at(-1);
    const outcome=last.match(/^(\S+)\s+\S+\s+exit=(\d+)$/);
    if(outcome&&Date.parse(outcome[1])>=finished&&outcome[2]!=='0')
      return {status:'FAIL',reason:'latest_run_failed'};
    const archive=join(destination,basename(names.at(-1),'.json'));
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(archive))hash.update(chunk);
    if(!/^[a-f0-9]{64}$/.test(receipt.sha256)||hash.digest('hex')!==receipt.sha256)
      return {status:'FAIL',reason:'checksum'};
    const lock=await stat(join(home,'running')).catch(()=>null);
    if(lock&&now-lock.mtimeMs>3*3600000)return {status:'FAIL',reason:'stale_lock_review_required'};
    return {status:'PASS',reason:'recent_archive_hash_matches',finished:receipt.finished,
      restoration:'UNVERIFIED: independent restore evidence required',running:!!lock};
  } catch { return {status:'FAIL',reason:'configuration_or_archive_unavailable'}; }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const result=await assess(recoveryHome());
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.status==='PASS'?0:1;
}
