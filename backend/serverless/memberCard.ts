import { isAddedCategory, membershipLabel } from "../lib/membershipCategory";
import { currentMembershipFees } from "../lib/membershipFeeSchedule";
import { missingMembershipFields, type MembershipBasics } from "../lib/membershipCompleteness";
import prisma from "../lib/prisma";
import { ANJUMAN_LOGO_PNG_BASE64 } from "../assets/anjumanLogo";
import { verificationQrSvg } from "./memberCardQr";

export const CARD_ORIGIN="https://anjumanearaian.org";
export function validMemberCode(v:unknown):v is string {return typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,55}$/.test(v);}
export function adultDob(dob:unknown,now=new Date()):boolean {
  const match=String(dob||"").match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if(!match)return false;
  const y=Number(match[1]),m=Number(match[2]),d=Number(match[3]);
  const date=new Date(Date.UTC(y,m-1,d));
  if(y<1900||date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return false;
  const cutoff=new Date(Date.UTC(now.getUTCFullYear()-18,now.getUTCMonth(),now.getUTCDate()));
  return date<=cutoff;
}
export function cardAllowed(m:MembershipBasics & {memberNo?:unknown;status?:string;isArchived?:boolean;showOnWeb?:boolean;visibility?:string|null}):boolean {
  return m.status==="approved"&&!m.isArchived&&missingMembershipFields(m).length===0&&validMemberCode(m.memberNo)&&adultDob(m.dob)&&(m.showOnWeb===true||m.visibility==="public");
}
const escape=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const clean=(v:unknown,max=180)=>String(v??"").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,max);
// Public fields sometimes contain accidental contact details in free text; redact rather than redistribute.
const publicText=(v:unknown,max=180)=>clean(v,max).replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"").replace(/(?:\+?92[-\s]?|0)3\d{2}[-\s]?\d{7}\b/g,"").replace(/\b\d{5}-?\d{7}-?\d\b/g,"").trim();
function photoSource(value:unknown):string {
  try{
    const u=new URL(String(value||""),CARD_ORIGIN);
    if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash)return "";
    if(u.origin===CARD_ORIGIN&&/^\/(?:uploads\/[A-Za-z0-9_.-]+|api\/files\/[A-Za-z0-9_-]+)$/.test(u.pathname))return u.href;
    if(u.hostname.endsWith(".public.blob.vercel-storage.com"))return u.href;
  }catch{}return "";
}
function membership(v:string){return membershipLabel(v);}
export async function findPublicCard(code:string){
  if(!validMemberCode(code))return null;
  // Read-only exact public code lookup. Archived records never qualify.
  const archived=await prisma.$queryRaw<Array<{id:string}>>`SELECT "id" FROM "Member" WHERE "memberNo" = ${code} AND COALESCE("isArchived", false) = true`;
  if(archived.length)return null;
  const m=await prisma.member.findFirst({where:{memberNo:code,status:"approved",OR:[{showOnWeb:true},{visibility:"public"}]},select:{
    status:true,address:true,phone:true,email:true,cnic:true,cnicFrontUrl:true,cnicBackUrl:true,paymentStatus:true,membershipBasis:true,memberNo:true,fullName:true,dob:true,showOnWeb:true,visibility:true,photoUrl:true,membershipType:true,occupation:true,designation:true,education:true,businessName:true,institutionName:true,
    organizationAssignments:{where:{isActive:true,organization:{isActive:true}},orderBy:{rank:"asc"},select:{role:true,rank:true}}
  }});
  if(!m||!cardAllowed(m))return null;
  // GOV-03/14: an added category is printed with its approved name.
  if(isAddedCategory(m.membershipType))await currentMembershipFees(prisma);
  // GOV-03/14: posts come only from the member's active assignments, ordered by the Role Master
  // (lowest displayOrder first), then by assignment rank. Duplicate titles are shown once.
  const assignments:Array<{role:string;rank:number}>=((m as any).organizationAssignments||[]);
  const roleNames=[...new Set(assignments.map(a=>a.role))];
  const master=roleNames.length?await prisma.governanceRoleMaster.findMany({where:{designation:{in:roleNames},isActive:true},select:{designation:true,displayOrder:true}}):[];
  const order=new Map<string,number>((master as Array<{designation:string;displayOrder:number}>).map(r=>[r.designation,r.displayOrder]));
  const posts:string[]=[...assignments].sort((a,b)=>(order.get(a.role)??9999)-(order.get(b.role)??9999)||a.rank-b.rank).map(a=>a.role).filter((r,i,all)=>all.indexOf(r)===i);
  // Explicit projection; no spreads of database rows, no contacts, address, family, DOB, finance or admin data.
  return {code:m.memberNo,name:publicText(m.fullName,120),photo:photoSource(m.photoUrl),membership:membership(m.membershipType),role:publicText(posts[0],100),roles:posts.map(r=>publicText(r,100)).filter(Boolean).join(" · "),designation:publicText(m.designation),profession:publicText(m.occupation),education:publicText(m.education),organization:publicText(m.businessName||m.institutionName)};
}
type Card=NonNullable<Awaited<ReturnType<typeof findPublicCard>>>;
// GOV-03/14: the card heading follows the member's actual active cabinet assignment only.
// An ordinary, lifetime or patron member without an assigned post is never labelled "Executive".
export function cardHeading(p:{role?:string;membership?:string}){return p.role||p.membership||"Member";}
export function renderExecutiveCard(p:Card) {
  const url=CARD_ORIGIN+"/members/verify/"+encodeURIComponent(p.code);
  const title=p.name+" | Official Member Profile | Anjuman-e-Araian Faisalabad";
  const desc=[p.role,p.membership,p.designation,p.organization].filter(Boolean).join(" · ");
  const qr="data:image/svg+xml;base64,"+Buffer.from(verificationQrSvg(url)).toString("base64");
  const logo="data:image/png;base64,"+ANJUMAN_LOGO_PNG_BASE64;
  const logoUrl=url+"?asset=logo";
  const fields=[["Anjuman Post",(p as any).roles||p.role],["Designation",p.designation],["Profession",p.profession],["Business / Institution",p.organization],["Education",p.education]].filter(([,v])=>v);
  const share=encodeURIComponent(url);
  const metaImage=p.photo||logoUrl;
  return '<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title><meta name="description" content="'+escape(desc)+'"><meta name="robots" content="noindex, follow"><link rel="canonical" href="'+escape(url)+'"><meta property="og:type" content="profile"><meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(desc)+'"><meta property="og:url" content="'+escape(url)+'"><meta property="og:image" content="'+escape(metaImage)+'"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+escape(title)+'"><meta name="twitter:description" content="'+escape(desc)+'"><meta name="twitter:image" content="'+escape(metaImage)+'"><link rel="stylesheet" href="/member-executive-card.css"><script src="/member-executive-card.js" defer></script></head><body><main><nav><a href="/members">← Member Directory</a><span>Official membership verification</span></nav><article id="executive-card" data-url="'+escape(url)+'"><header><img id="association-logo" src="'+logo+'" alt="Anjuman-e-Araian logo"><div><p>ANJUMAN-E-ARAIAN FAISALABAD</p><h1>'+escape(cardHeading(p))+'</h1><p class="card-kicker">OFFICIAL DIGITAL MEMBERSHIP CARD</p></div></header><div class="card-body"><div class="identity" dir="ltr">'+(p.photo?'<img id="member-photo" src="'+escape(p.photo)+'" alt="'+escape(p.name)+'" referrerpolicy="no-referrer">':'<div class="placeholder" aria-label="No published photo">MEMBER</div>')+'<div class="identity-info"><span class="verified">✓ Approved Member Record</span><h2 id="member-name" dir="ltr">'+escape(p.name)+'</h2>'+(p.role?'<p id="membership-label">'+escape(p.membership)+'</p>':'')+'<p id="member-code" dir="ltr">'+escape(p.code)+'</p></div></div><dl class="professional-fields">'+fields.map(([k,v])=>'<div><dt>'+escape(k)+'</dt><dd dir="ltr">'+escape(v)+'</dd></div>').join("")+'</dl><div class="verification" dir="ltr"><img id="verification-qr" src="'+qr+'" alt="Scan to verify current membership"><div><strong>Scan Now to Verify Membership</strong><p>Current approval and public visibility are checked on the official website. A saved card is not proof of current membership.</p><a href="'+escape(qr)+'" download="Anjuman-'+escape(p.code)+'-QR.svg">Download QR</a></div></div></div><footer>Official Member Profile · anjumanearaian.org</footer></article><section class="actions" dir="ltr" aria-label="Share or download"><button id="copy-link">Copy profile link</button><button id="native-share">Share / Instagram DM</button><button id="download-card">Download PNG card</button><button id="print-card">Print / Save PDF</button><a href="https://wa.me/?text='+share+'" target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="https://www.facebook.com/sharer/sharer.php?u='+share+'" target="_blank" rel="noopener noreferrer">Facebook</a><a href="https://www.linkedin.com/sharing/share-offsite/?url='+share+'" target="_blank" rel="noopener noreferrer">LinkedIn</a><a href="https://twitter.com/intent/tweet?url='+share+'" target="_blank" rel="noopener noreferrer">X</a></section><p id="card-message" role="status" aria-live="polite"></p><p class="note">Public professional information only. Contact and private records are excluded. Share the official link to verify current status.</p></main></body></html>';
}
export async function handleMemberCard(req:any,res:any,code:string){
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Robots-Tag","noindex, follow");
  res.setHeader("Referrer-Policy","no-referrer");
  try{
    const p=await findPublicCard(code);
    if(!p)return res.status(404).send("Public membership verification is unavailable.");
    const params=new URL(String(req.url||"/"),CARD_ORIGIN).searchParams;
    const asset=params.get("asset")||req.query?.asset;
    if(asset==="logo"){res.setHeader("Content-Type","image/png");return res.status(200).send(Buffer.from(ANJUMAN_LOGO_PNG_BASE64,"base64"));}
    res.setHeader("Content-Type","text/html; charset=utf-8");
    return res.status(200).send(renderExecutiveCard(p));
  }catch{ return res.status(503).send("Membership verification temporarily unavailable.");}
}
