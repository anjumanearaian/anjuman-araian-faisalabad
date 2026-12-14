// GOV-09/11: never release a confidential export after its administrative grant expires.
export function officeExportSessionValid(actor:unknown,nowMs=Date.now()):boolean{
 if(!actor||typeof actor!=="object")return false;
 const a=actor as {id?:unknown;role?:unknown;exp?:unknown};
 return typeof a.id==="string"&&a.id.trim().length>0&&
   ["admin","super_admin","welfare_manager","matrimonial_manager"].includes(String(a.role))&&
   typeof a.exp==="number"&&Number.isFinite(a.exp)&&a.exp*1000>nowMs;
}
export function officeExportSnapshotValid(before:unknown,after:unknown,reviewBefore:unknown,reviewAfter:unknown):boolean{
 if(before==null||after==null)return false;
 const stamp=(v:unknown)=>v instanceof Date?v.getTime():typeof v==="string"?Date.parse(v):NaN;
 const b=stamp(before),a=stamp(after);
 return Number.isFinite(b)&&b===a&&String(reviewBefore??"")===String(reviewAfter??"");
}
