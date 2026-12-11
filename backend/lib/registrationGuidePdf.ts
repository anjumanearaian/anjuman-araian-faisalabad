// Static, non-personal registration guide. No applicant data, tokens or external dependencies.
export function registrationGuidePdf():Buffer {
 const esc=(s:string)=>s.replace(/[\\()]/g,"\\$&");
 const commands:string[]=[];
 const text=(x:number,y:number,size:number,s:string,bold=false,color="0.12 0.20 0.15")=>commands.push(`BT /${bold?"F2":"F1"} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${esc(s)}) Tj ET`);
 commands.push("0.10 0.30 0.18 rg 0 734 595 108 re f","0.78 0.63 0.30 rg 0 729 595 5 re f");
 text(42,800,15,"ANJUMAN-E-ARAIAN FAISALABAD",true,"1 1 1");
 text(42,766,23,"Membership Registration Guide",true,"1 1 1");
 text(42,700,11,"Reference copy only - not a submitted application or membership certificate.");
 text(42,679,11,"Use the same registered email to sign in and resume your saved form.");
 const sections=[
 ["01  Personal Information","Full name, father's name, identity details and date of birth."],
 ["02  Contact and Location","Phone, city, province and full address."],
 ["03  Education and Work","Education, occupation, designation and business or institution."],
 ["04  Membership","Select the applicable membership category and complete its requirements."],
 ["05  Family Information","Complete the applicable family information in the secure online form."],
 ["06  Documents","Prepare your photo, CNIC front and back, and payment proof."]
 ];
 let y=642;
 for(const [title,detail] of sections){
  text(42,y,13,title,true);text(42,y-20,10,detail);
  commands.push(`0.87 0.90 0.87 RG 42 ${y-31} m 553 ${y-31} l S`);
  y-=55;
 }
 text(42,286,13,"Resume and submit",true);
 text(42,263,11,"https://anjumanearaian.org/member/register",true);
 text(42,241,10,"Request a fresh OTP when needed. Each code is valid for 10 minutes.");
 text(42,220,10,"Review all fields, upload required documents and submit the application.");
 text(42,199,10,"Payment verification and membership approval are separate processes.");
 text(42,163,10,"For privacy, this guide does not include saved personal data or documents.");
 text(42,143,10,"Do not email identity documents, passwords or OTP codes.");
 commands.push("0.10 0.30 0.18 rg 0 0 595 57 re f");
 text(42,23,11,"Membership Department | anjumanearaian.org",true,"1 1 1");
 const stream=commands.join("\n")+"\n";
 const objects=[
 "<< /Type /Catalog /Pages 2 0 R >>",
 "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
 "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
 "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
 "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
 `<< /Length ${Buffer.byteLength(stream,"ascii")} >>\nstream\n${stream}endstream`
 ];
 let pdf="%PDF-1.4\n";const offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`;});
 const xref=Buffer.byteLength(pdf,"ascii");
 pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 return Buffer.from(pdf,"ascii");
}
