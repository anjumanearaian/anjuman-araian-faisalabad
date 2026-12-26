// GOV-03/09: never render raw HTML or fetch external resources; no photos or attachments in this PDF.
export type PdfRow={kind:"section"|"row"|"note"|"annexure"|"line";label?:string;value?:string};
export function escapePdfText(value:unknown):string {
 return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
}
function direction(value:unknown):"rtl"|"ltr"{
 const first=String(value??"").match(/\p{L}/u)?.[0]||"";
 return /\p{Script=Arabic}/u.test(first)?"rtl":"ltr";
}
export const officeSheet=(title:string,subtitle:string,rows:PdfRow[],notice:string)=>({title,subtitle,rows,notice});
export function officePdfHtml(title:string,subtitle:string,rows:PdfRow[],notice:string):string{
 if(rows.length>500||[title,subtitle,notice].some(v=>String(v??"").length>20000)||rows.some(r=>String(r.value??"").length>20000||String(r.label??"").length>20000))throw Error("Document exceeds the safe rendering limit.");
 const body=rows.map(r=>r.kind==="annexure"?'<h2 class="annexure">'+escapePdfText(r.value)+'</h2>':r.kind==="line"?'<div class="signature"><span>'+escapePdfText(r.label)+'</span></div>':r.kind==="section"?'<h2>'+escapePdfText(r.value)+'</h2>':'<div class="record"><b>'+escapePdfText(r.label)+'</b><div dir="'+direction(r.value)+'">'+escapePdfText(r.value)+'</div></div>').join("");
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+escapePdfText(title)+'</title><style>@page{size:A4;margin:18mm 16mm;@bottom-right{content:"Page " counter(page) " / " counter(pages);font:11pt sans-serif;color:#58675d}}body{font-family:"Noto Naskh Arabic","Noto Sans",sans-serif;font-size:14pt;line-height:1.65;color:#202b24}header{border-bottom:3px solid #c8a04a;padding:0 0 10px;margin-bottom:14px}h1{font-size:23pt;color:#174a35;margin:0}h2{font-size:16pt;background:#eef4ee;color:#174a35;padding:5px 8px;break-after:avoid}b{display:block;color:#174a35;font-size:12pt}.record{border-bottom:1px solid #d8e2da;padding:5px 0;overflow-wrap:anywhere;white-space:pre-wrap}.annexure{break-before:page}.signature{border-top:1px solid #65776b;margin-top:18px;padding-top:4px;break-inside:avoid;font-size:12pt;color:#58675d}.notice{border:1px solid #c8a04a;padding:10px;margin:12px 0;break-inside:avoid}</style></head><body><header><h1>'+escapePdfText(title)+'</h1><p lang="ur" dir="rtl">انجمن آرائیاں فیصل آباد | انتظامی دستاویز</p><p>'+escapePdfText(subtitle)+'</p></header><p class="notice" dir="auto">'+escapePdfText(notice)+'</p>'+body+'</body></html>';
}
