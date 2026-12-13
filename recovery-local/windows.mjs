// GOV-01/05/09/11. One local, disposable rehearsal. Never publish or use live data.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
const cwd=fileURLToPath(new URL('.',import.meta.url));
const env={...process.env};
for(const k of Object.keys(env))if(/^(DOCKER_HOST|DOCKER_CONTEXT|DOCKER_TLS_VERIFY|DOCKER_CERT_PATH|COMPOSE_|BUILDX_|BUILDKIT_)/i.test(k))delete env[k];
env.AEA_DRILL_PASSWORD=randomBytes(32).toString('hex');
const docker=(...args)=>execFileSync('docker.exe',args,{cwd,env,encoding:'utf8',timeout:20000}).trim();
function main(mode){
  if(!['check','start','stop'].includes(mode))throw Error('Unknown mode');
  const ctx=docker('context','show');
  if(!['default','desktop-linux'].includes(ctx))throw Error('Select a local Windows Docker context first.');
  const endpoint=docker('context','inspect',ctx,'--format','{{.Endpoints.docker.Host}}');
  if(!/^npipe:\/\/\/\/\.\/pipe\/(docker_engine|dockerDesktopLinuxEngine)$/.test(endpoint))throw Error('Local Docker pipe required.');
  const args=['--context',ctx];
  const engine=docker(...args,'version','--format','{{.Server.Os}} {{.Server.Version}}');
  const compose=docker(...args,'compose','version','--short').replace(/^v/,'').split('.').map(Number);
  if(!/^linux (?:2[89]|[3-9][0-9])\./.test(engine)||!(compose[0]>2||(compose[0]===2&&compose[1]>=24)))throw Error('Requires Linux engine 28+ and Compose 2.24+.');
  const dc=(...a)=>execFileSync('docker.exe',[...args,'compose','--env-file','empty.env','-f','compose.yaml','-p','aea-drill',...a],{cwd,env,stdio:'inherit',timeout:1800000});
  dc('config','-q');
  console.log('Local Docker and Compose are ready. No production connection.');
  if(mode==='stop')return dc('down');
  if(mode==='check')return;
  const input=createInterface({input:process.stdin,output:process.stdout});
  return input.question('Build a temporary test site? Downloads may use bandwidth. Type START: ').then(answer=>{
    if(answer!=='START')return;
    dc('up','-d','--build','--wait','--wait-timeout','180');
    dc('exec','-T','db','sh','/opt/drill.sh');
    dc('exec','-T','web','node','recovery-local/check.mjs');
    console.log('Test passed. Open http://127.0.0.1:8787 then run Stop-Docker-Test.cmd when finished.');
  }).finally(()=>input.close());
}
try { await main(process.argv[2]||'check'); }
catch(e){console.error(e.code==='ENOENT'?'Docker CLI not found.':e.status!==undefined?'Docker test failed. Check the local Linux engine. Use Stop-Docker-Test.cmd after a failed start.':e.message);process.exitCode=1;}
