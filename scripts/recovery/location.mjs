// AEA-BK-03 GOV-01/05/09/10/11/12: dedicated Windows E: workspace, never fall back to C:.
import {homedir} from 'node:os';
import {join,win32} from 'node:path';
import {realpath,lstat} from 'node:fs/promises';

export const windowsHome=String.raw`E:\Anjuman-Recovery`;
export const windowsArchive=String.raw`E:\Anjuman-Backup`;
export function recoveryHome(platform=process.platform,userHome=homedir()) {
  return platform==='win32'?windowsHome:join(userHome,'.aea-recovery');
}
export function verifyWindowsDestination(destination) {
  if(typeof destination!=='string'||destination.toLowerCase()!==windowsArchive.toLowerCase())
    throw Error('approved E: archive destination required; no C: fallback');
}
export async function verifyWindowsEntry(path,directory) {
  const info=await lstat(path);
  if(info.isSymbolicLink() || (directory?!info.isDirectory():!info.isFile()) ||
     win32.normalize(await realpath(path)).toLowerCase()!==win32.normalize(path).toLowerCase())
    throw Error('recovery path unavailable or redirected');
}
// No creation of secret files, directory redirects or changes to system-wide environment.
// The custodian must establish private ACLs and verify BitLocker separately in the reviewed installer.
export async function setWindowsEnvironment(kitPath) {
  if(process.platform!=='win32')return;
  const kit=win32.join(windowsHome,'kit');
  if(win32.normalize(kitPath).toLowerCase()!==kit.toLowerCase()) throw Error('run reviewed kit from E:');
  for(const path of [windowsHome,windowsArchive,kit,win32.join(windowsHome,'tmp'),win32.join(windowsHome,'npm-cache')])
    await verifyWindowsEntry(path,true);
  for(const name of ['settings.json','pg_service.conf','pgpass.conf','root.crt'])
    await verifyWindowsEntry(win32.join(windowsHome,name),false);
  for(const key of ['TEMP','TMP','TMPDIR'])process.env[key]=win32.join(windowsHome,'tmp');
  process.env.npm_config_cache=win32.join(windowsHome,'npm-cache');
  process.env.PGSERVICEFILE=win32.join(windowsHome,'pg_service.conf');
  process.env.PGPASSFILE=win32.join(windowsHome,'pgpass.conf');
  process.env.PGSSLROOTCERT=win32.join(windowsHome,'root.crt');
}
