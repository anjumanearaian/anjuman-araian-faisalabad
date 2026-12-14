import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,writeFile,readFile,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,isAbsolute} from "node:path";
import {pathToFileURL} from "node:url";
const run=promisify(execFile);
let rendering=false;
// Only call with escaped, server-produced officePdfHtml; never caller-supplied HTML.
export async function renderOfficeUnicodeDocx(html:string):Promise<Buffer>{
  const renderer=process.env.AEA_LIBREOFFICE_PATH;
  if(!renderer||!isAbsolute(renderer))throw Object.assign(Error("Approved local Word renderer is not configured."),{status:503});
  if(rendering)throw Object.assign(Error("Word renderer is busy."),{status:503});
  if(Buffer.byteLength(html,"utf8")>2*1024*1024)throw Object.assign(Error("Document exceeds the safe size limit."),{status:413});
  rendering=true;let dir="";
  try{
    dir=await mkdtemp(join(tmpdir(),"aea-office-word-"));
    const source=join(dir,"document.html"),output=join(dir,"document.docx");
    await writeFile(source,html,{encoding:"utf8",mode:0o600});
    const env={PATH:process.env.PATH||"/usr/bin:/bin",HOME:dir,XDG_CACHE_HOME:dir,LANG:"C.UTF-8"};
    const fonts=await run("fc-match",["-f","%{family}","Noto Naskh Arabic:lang=ur"],{env,timeout:5000,maxBuffer:4096});
    if(!fonts.stdout.includes("Noto Naskh Arabic"))throw Error("Required Urdu font unavailable");
    await run(renderer,["-env:UserInstallation="+pathToFileURL(join(dir,"profile")).href,"--headless","--convert-to","docx:Office Open XML Text","--outdir",dir,source],{cwd:dir,env,timeout:30000,maxBuffer:65536});
    const metadata=await stat(output);if(metadata.size<100||metadata.size>12*1024*1024)throw Error("Word size invalid");
    const result=await readFile(output);
    if(result.subarray(0,4).toString("hex")!=="504b0304")throw Error("Invalid Word archive");
    return result;
  }catch{throw Object.assign(Error("Unicode Word generation unavailable. Check the approved renderer and Urdu fonts."),{status:503});}
  finally{try{if(dir)await rm(dir,{recursive:true,force:true});}finally{rendering=false;}}
}
