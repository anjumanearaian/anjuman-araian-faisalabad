import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,writeFile,readFile,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,isAbsolute} from "node:path";
const run=promisify(execFile);
let rendering=false;
// GOV-05/09/11: optional, local trusted renderer. No external URL, remote service or ASCII fallback.
/** False on the live host: then the browser of the signed-in person makes the PDF from the same rows. */
export const pdfRendererReady=()=>{const r=process.env.AEA_WEASYPRINT_PATH;return Boolean(r&&isAbsolute(r));};
export async function renderOfficeUnicodePdf(html:string):Promise<Buffer>{
 const renderer=process.env.AEA_WEASYPRINT_PATH;
 if(!renderer||!isAbsolute(renderer))throw Object.assign(Error("Server Unicode PDF renderer is not configured. Use the existing browser print until the approved local renderer is available."),{status:503});
 if(rendering)throw Object.assign(Error("PDF renderer is busy. Retry."),{status:503});
 if(Buffer.byteLength(html,"utf8")>2*1024*1024)throw Object.assign(Error("Document exceeds the safe size limit."),{status:413});
 rendering=true;let dir="";
 try{
  dir=await mkdtemp(join(tmpdir(),"aea-office-pdf-"));
  const source=join(dir,"document.html"),output=join(dir,"document.pdf");
  await writeFile(source,html,{encoding:"utf8",mode:0o600});
  const env={PATH:process.env.PATH||"/usr/bin:/bin",HOME:dir,XDG_CACHE_HOME:dir,LANG:"C.UTF-8"};
  const fonts=await run("fc-match",["-f","%{family}","Noto Naskh Arabic:lang=ur"],{env,timeout:5000,maxBuffer:4096});
  if(!fonts.stdout.includes("Noto Naskh Arabic"))throw Error("Required Urdu font unavailable");
  await run(renderer,["--media-type","print",source,output],{cwd:dir,env,timeout:30000,maxBuffer:65536});
  const metadata=await stat(output);
  if(metadata.size<100||metadata.size>12*1024*1024)throw Error("PDF size invalid");
  const buffer=await readFile(output);
  if(buffer.subarray(0,5).toString()!=="%PDF-")throw Error("Invalid PDF");
  return buffer;
 }catch{throw Object.assign(Error("Unicode PDF generation unavailable. The renderer or Urdu fonts require authorized configuration."),{status:503});}
 finally{try{if(dir)await rm(dir,{recursive:true,force:true});}finally{rendering=false;}}
}
