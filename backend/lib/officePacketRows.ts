import {buildRows} from "./matrimonialPdf";
import type {PdfRow} from "./officePdfHtml";
import {buildCaseMinutesRows} from "./caseReviewMinutes";
// GOV-03/09/11: server packet includes existing office sections and annexures.
// Attachment content is intentionally never read or embedded.
const annexures=[
  {
    "title": "Annexure A · Adult candidate declaration / بالغ امیدوار کا بیان",
    "clauses": [
      "I am the adult candidate and I personally make this declaration. A representative may not sign or give consent on my behalf.",
      "I confirm that the information, documents, photographs, family details, education, employment and marital-status information supplied by me/us is, to the best of my/our knowledge, true and not deliberately misleading.",
      "I will promptly inform the matrimonial manager if any material information changes, including marital status, residence, contact information or availability for matching.",
      "I understand that compatibility percentages are computer-assisted decision support based on supplied profile/preferences. They are not a psychological assessment, background verification, recommendation or guarantee of marriage suitability or success.",
      "I consent to the use of the supplied information for private matching, committee/manager review and consent-controlled introductions in accordance with the selected privacy settings."
    ],
    "lines": [
      "Adult candidate name / بالغ امیدوار کا نام",
      "Relationship to Candidate",
      "CNIC / ID No. (if recorded for verification)",
      "Mobile / Contact",
      "Signature / Thumb Impression",
      "Date",
      "Witness / Authorized Officer",
      "Officer Signature & Date"
    ],
    "checklist": []
  },
  {
    "title": "Annexure B · Matching, Introduction, Privacy & Responsibility Acknowledgement",
    "clauses": [
      "Before consent, the other side may receive only an anonymized profile code, compatibility percentage and privacy-permitted basic profile information.",
      "Name, photograph, phone/contact and sensitive information are released only according to the recorded consent workflow and privacy permissions.",
      "The candidate/family is responsible for independently verifying identity, age, marital status, family background, education, employment/business, residence/visa status, financial claims and any other material fact before relying on it.",
      "The service does not conduct or guarantee police, legal, financial, medical, immigration, employment or other specialist due diligence unless a specific verification is expressly recorded in writing.",
      "Meetings, travel, gifts, loans, payments, engagement/marriage arrangements and any private communication or transaction between the parties are their own decisions and responsibility. No payment should be made to another candidate/family merely because a match was introduced by the service.",
      "Either side may decline an introduction without receiving the other side's private contact details. A match score or acceptance of an introduction is not acceptance of a marriage proposal.",
      "I understand that the service may suspend a profile or introduction where consent, identity, conduct or information appears unreliable, incomplete or inconsistent."
    ],
    "lines": [
      "Adult candidate name / بالغ امیدوار کا نام",
      "Relationship to Candidate",
      "CNIC / ID No. (if recorded for verification)",
      "Mobile / Contact",
      "Signature / Thumb Impression",
      "Date",
      "Witness / Authorized Officer",
      "Officer Signature & Date"
    ],
    "checklist": []
  },
  {
    "title": "Annexure C · Verification & Introduction Record",
    "clauses": [],
    "lines": [
      "Verification / consent notes",
      "Match / request reference",
      "Consent method (portal / phone / office / signed form / family meeting)",
      "Date & time",
      "Matrimonial manager / authorized officer",
      "Officer signature"
    ],
    "checklist": [
      "Independent adult candidate consent evidence checked",
      "Candidate photo on file",
      "Identity document checked (if applicable)",
      "Two references recorded",
      "Education claim checked (if applicable)",
      "Employment/business claim checked (if applicable)",
      "Payment / service fee status recorded",
      "Privacy settings explained",
      "Match percentage shown to client",
      "Other side reviewed anonymized basics",
      "Consent method documented",
      "Contact/photo release follows privacy settings"
    ]
  },
  {
    "title": "Annexure D · File acknowledgement and finance slip",
    "clauses": [],
    "lines": [
      "Application date / officer / next review",
      "Items received and outstanding documents",
      "Finance receipt number and ledger reference",
      "Amount received in figures and words / date / payment method",
      "Approved concession or refund reference, if applicable",
      "Finance officer and applicant signatures",
      "Candidate / date",
      "Authorised representative / relationship / date"
    ],
    "checklist": []
  },
  {
    "title": "Annexure E · Case review and closure record",
    "clauses": [],
    "lines": [
      "Candidate request / date / channel",
      "Outcome and optional reason",
      "Evidence checked / reference only",
      "Contact stopped / permissions reviewed / finance reconciled",
      "Retention review date and action",
      "Officer and reviewing manager signatures / date"
    ],
    "checklist": []
  }
];
const voluntary="I am an adult acting freely. I may refuse an introduction, withhold consent or ask for closure. I will not pressure either family, demand dowry, gifts, transfers or a private commission, or seek payment in exchange for an introduction. I will not forward confidential information. This does not waive any lawful right, including mehr.";
const voluntaryUr="میں اپنی آزاد مرضی سے شریک ہوں۔ میں کسی تعارف یا شادی کے لیے دباؤ نہیں ڈالوں گا یا گی۔ میں جہیز، تحفے، رقم یا کمیشن کی شرط نہیں رکھوں گا یا گی۔ دونوں خاندانوں کی عزت، حقِ انکار اور رازداری کا خیال رکھوں گا یا گی۔ اس بیان سے حق مہر یا کوئی قانونی حق ختم نہیں ہوتا۔";
const householdKeys=["Home district / آبائی ضلع","Degree & specialisation","Father’s occupation","Mother’s occupation","Brothers","Sisters","Married siblings","Work after marriage","Children or dependants (no names)"];
const behaviorKeys=["familyInvolvement","communicationDirectness","conflictPace","financialPlanning","socialLifestyle","careerPriority","relocationFlexibility","religiousPractice"];
export function buildOfficePacketRows(profile:Record<string,any>,files:{kind:string}[],reviews:Record<string,any>[]):PdfRow[]{
 const rows:PdfRow[]=[];
 const section=(value:string)=>rows.push({kind:"section",value});
 const add=(label:string,value:unknown)=>rows.push({kind:"row",label,value:value===undefined||value===null||String(value).trim()===""?"Not recorded":String(value)});
 const note=(label:string,value:string)=>rows.push({kind:"note",label,value});
 const line=(label:string)=>rows.push({kind:"line",label});
 const d=profile.profileData||{},pref=profile.preferenceData||{},privacy=profile.privacyData||{};
 const refs=Array.isArray(d.references)?d.references:[];
 section("Office file inventory / دفتری فائل");
 add("Photo record",profile.photoUrl?"On file; image excluded":"Not recorded");
 add("CNIC front / شناختی کارڈ",files.some(f=>f.kind==="cnic-front")?"On file; copy excluded":"Missing");
 add("CNIC back",files.some(f=>f.kind==="cnic-back")?"On file; copy excluded":"Missing");
 add("Supporting evidence count",files.filter(f=>f.kind==="supporting").length);
 add("Payment proof",profile.paymentProofUrl?"On file; copy excluded":"Not recorded");
 add("Supporting uploads",Array.isArray(profile.additionalPhotos)?profile.additionalPhotos.length:0);
 note("Evidence rule","Receipt of a document does not establish verification.");
 rows.push(...buildRows(profile));
 section("Additional internal record / اضافی دفتری ریکارڈ");
 for(const key of householdKeys)if(pref.household?.[key])add(key,pref.household[key]); // earlier office form
 for(const key of behaviorKeys){const n=d.behavior?.[key];if(Number.isInteger(n)&&n>=1&&n<=5)add("Self-reported field: "+key,n+"/5");}
 add("Quoted fee (PKR) / مقررہ فیس",profile.feeAmount);
 add("Recorded consent checkbox timestamp (not independent verification)",profile.candidateConsentAt);
 note("Candidate consent / رضامندی","A family or office declaration is not candidate consent. Do not release this internal packet externally; separate independent consent evidence and recipient authorization are required.");
 add("Legal assistance request",d.legalAssistanceRequested===true?"Requested; disclosure not authorized":"Not requested");
 add("Last profile email",profile.lastProfileEmailAt||"Not sent");
 for(const key of ["shareGroup","shareInstitution","shareAgeRange","privateIntro","broadLocation","showHeight"])add("Privacy: "+key,privacy[key]===true?"Yes":privacy[key]===false?"No":"Not recorded");
 section("Reference review details / حوالہ جات کی جانچ");
 for(const [i,ref] of refs.entries()){
   add("Reference "+(i+1)+" relationship",ref?.relationship);
   add("Recorded reference status",ref?.verificationStatus||"Not officially verified");
 }
 if(!refs.length)add("References","Not recorded");
 for(const [i,a] of annexures.entries()){
  rows.push({kind:"annexure",value:a.title});
  if(i===0||i===1)note("Status","Unsigned declaration template, version AEA-MAT-V5.1-DRAFT-01. It does not establish consent or legal acceptance. Legal review and independently verified candidate consent are required.");
  if(i===0){note("Separate representative declaration / نمائندے کا الگ بیان","I declare my relationship and authority accurately. I understand that my declaration cannot replace the adult candidate’s consent. / میں اپنے رشتے اور اختیار کے بارے میں درست بیان دیتا یا دیتی ہوں۔ میری اجازت بالغ امیدوار کی آزادانہ رضامندی کا متبادل نہیں۔");line("Representative ID / relationship / authorization reference");line("Representative signature / date (separate from candidate)");}
  for(const [j,clause] of a.clauses.entries())note("Clause "+(j+1),clause);
  for(const item of a.checklist)add("Unchecked checklist item",item);
  if(i===2)note("Record rule","Complete only items actually checked. Blank items are not verified.");
  if(i===3){add("Recorded quote (PKR)",profile.feeAmount);add("Recorded payment status",profile.paymentStatus);note("Not a financial receipt","Only the reconciled finance ledger can establish a payment receipt.");note("Voluntary declaration (unsigned)",voluntary);note("اردو بیان (غیر دستخط شدہ)",voluntaryUr);}
  if(i===4){
    add("Latest recorded outcome",reviews[0]?.outcome);
    rows.push(...buildCaseMinutesRows(profile,reviews,true));
    note("Closure rule","A reported outcome is not a confirmed outcome. Record the evidence and permissions separately.");
  }
  if(i===1)note("Legal review","The acknowledgement does not exclude responsibilities that cannot lawfully be excluded. Binding legal wording requires authorized legal review.");
  for(const label of a.lines)line(label);
 }
 return rows;
}
