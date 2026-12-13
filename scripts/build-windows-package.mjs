// AEA-BK-03 GOV-01/05/09/11/12. Source-only package from a clean committed checkout.
// Usage: node scripts/build-windows-package.mjs OUTPUT_DIRECTORY
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim();
const out=process.argv[2];if(!out)throw Error('Specify an output directory outside the checkout.');
const root=resolve(git('rev-parse','--show-toplevel')),target=resolve(out);
if(target===root||target.startsWith(root+ (process.platform==='win32'?'\\':'/')))throw Error('Output must be outside the checkout.');
if(git('status','--porcelain'))throw Error('Use a clean reviewed checkout.');
const sha=git('rev-parse','HEAD');
const scratch=await mkdtemp(join(tmpdir(),'aea-package-'));
const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
try {
  const source=join(scratch,'source.zip'),bundle=join(scratch,'source.bundle');
  git('archive','--format=zip','--output='+source,sha);
  git('bundle','create',bundle,'HEAD');git('bundle','verify',bundle);
  const stage=join(scratch,'package');await mkdir(stage);
  execFileSync('tar',['-xf',source,'-C',stage],{windowsHide:true});
  const offline=join(stage,'Offline');await mkdir(offline);
  for(const [from,name] of [[source,'Anjuman-Website.zip'],[bundle,'Anjuman-Source.bundle']]) {
    const path=join(offline,name);await copyFile(from,path);
    await writeFile(path+'.sha256',await digest(path)+'\n');
  }
  for(const name of ['Start-Here.cmd','Readiness.ps1'])await copyFile(join(stage,'scripts','recovery',name),join(stage,name));
  await writeFile(join(stage,'PACKAGE-INFO.txt'),'Source revision: '+sha+'\nCODE ONLY. No live database, keys or restored-backup certification. Read scripts/recovery/README.md.\n');
  await mkdir(target,{recursive:true});
  const name='Anjuman-Windows-'+sha.slice(0,12)+'.zip',file=join(target,name);
  // Refuse overwriting a published version.
  await writeFile(file,'',{flag:'wx'});
  execFileSync('tar',['-a','-cf',file,'-C',stage,'.'],{windowsHide:true});
  const sha256=await digest(file);await writeFile(file+'.sha256',sha256+'  '+name+'\n',{flag:'wx'});
  console.log(JSON.stringify({file,sha256,source:sha,restore:'UNVERIFIED'}));
} finally {await rm(scratch,{recursive:true,force:true});}
