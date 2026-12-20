import { Router, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { requireSuperAdmin } from "../middleware/auth";

// AEA-BK-02 / GOV-01/05/09/10/11: no database export inside the web request.
const repo = "anjumanearaian/anjuman-private-recovery";
const base = "https://api.github.com/repos/" + repo;
const workflow = "/actions/workflows/aea-backup.yml";
const router = Router();
router.use(requireSuperAdmin);
router.use((_req,res,next)=>{res.set("Cache-Control","private, no-store");next();});
function enabled(){return process.env.VERCEL_ENV==="production" && process.env.AEA_ONLINE_BACKUP_ENABLED==="true" && !!process.env.AEA_BACKUP_ACTIONS_TOKEN;}
async function gh(path:string, init:RequestInit={}) {
  const token=process.env.AEA_BACKUP_ACTIONS_TOKEN;
  if (!enabled() || !token) throw Error("disabled");
  return fetch(base+path,{...init,redirect:"manual",signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"}});
}
async function json(path:string) {
  const r=await gh(path); if(!r.ok)throw Error("provider"); return r.json();
}
async function privateWorker(){
  const p=await json("");
  if(p.full_name!==repo||p.private!==true||p.visibility!=="private")throw Error("private worker required");
}
async function runs(){
  const data=await json(workflow+"/runs?branch=main&per_page=20");
  if (!Array.isArray(data.workflow_runs)) throw Error("provider");
  return data.workflow_runs.filter((r:any)=>r.head_branch==="main"&&["workflow_dispatch","schedule"].includes(r.event)&&Number.isSafeInteger(r.id));
}
async function artifacts(id:number){
  const data=await json("/actions/runs/"+id+"/artifacts?per_page=100");
  if(!Array.isArray(data.artifacts))throw Error("provider");
  return data.artifacts.filter((a:any)=>a.name==="aea-encrypted-backup-"+id&&!a.expired&&Number.isSafeInteger(a.id));
}
function failure(res:Response){res.status(503).json({error:"Online backup is unavailable. No backup has been certified. Contact the recovery custodian."});}
router.get("/",async(_req,res)=>{
  if(!enabled())return void res.json({enabled:false,runs:[]});
  try{
    await privateWorker();
    const result=await runs();
    const summaries=await Promise.all(result.slice(0,10).map(async(r:any)=>{
      const files=r.conclusion==="success"?await artifacts(r.id):[];
      return {id:r.id,status:r.status,conclusion:r.conclusion,createdAt:r.created_at,artifactId:files.length===1?files[0].id:null};
    }));
    res.json({enabled:true,runs:summaries});
  } catch {failure(res);}
});
router.post("/",async(req:Request,res:Response)=>{
  if(!enabled())return void failure(res);
  try{
    await privateWorker();
    if((await runs()).some((r:any)=>r.status!=="completed"))return void res.status(409).json({error:"A backup is already running. Refresh its status."});
    const actor=String((req as any).user?.id||"");
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(actor))return void res.status(403).json({error:"Administrator could not be identified."});
    const id=randomUUID();
    const r=await gh(workflow+"/dispatches",{method:"POST",body:JSON.stringify({ref:"main",inputs:{request_id:id,actor}})});
    if(!r.ok)throw Error("dispatch");
    console.info("[AEA_BACKUP_REQUEST]",{id,actor});
    res.status(202).json({requested:true,requestId:id});
  } catch{failure(res);}
});
router.post("/download",async(req,res)=>{
  if(!enabled())return void failure(res);
  try{
    await privateWorker();
    const id=Number(req.body?.runId), artifactId=Number(req.body?.artifactId);
    if(!Number.isSafeInteger(id)||id<=0||!Number.isSafeInteger(artifactId)||artifactId<=0)return void res.status(400).json({error:"Invalid backup reference."});
    const run=(await runs()).find((r:any)=>r.id===id&&r.status==="completed"&&r.conclusion==="success");
    if(!run || !(await artifacts(id)).some((a:any)=>a.id===artifactId))return void res.status(404).json({error:"Verified encrypted download is not available."});
    const r=await gh("/actions/artifacts/"+artifactId+"/zip");
    const loc=r.headers.get("location");
    if(r.status!==302||!loc)throw Error("download");
    const url=new URL(loc);
    if(url.protocol!=="https:"||url.username||url.password)throw Error("download");
    console.info("[AEA_BACKUP_DOWNLOAD]",{runId:id,actor:String((req as any).user?.id||"")});
    res.json({url:loc});
  } catch{failure(res);}
});
export default router;
