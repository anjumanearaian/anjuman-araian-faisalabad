import { PhotoSet, galleryOf } from "../components/matrimonial/CandidatePhotos";
import { SecureMatrimonialImage } from "../components/SecureMatrimonialImage";
import {unresolvedOther} from "../components/ui/OtherChoice";
import {OtherChoice, HeightFeetInches} from "../components/ui/OtherChoice";
import {ProtectedSummaryActions} from "../components/admin/ProtectedSummaryActions";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, CheckCircle, ChevronDown, FileCheck2, Heart, Loader2, LockKeyhole, Save, ShieldCheck, Upload, Camera } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { BehaviorQuestionnaire, ReadinessPanel, TimelineField } from "../components/matrimonial/MatrimonialSmartFields";
import { apiClient } from "../lib/apiClient";
import { uploadFile } from "../lib/upload";
import { AFFIDAVIT_VERSION, AFFIDAVIT_RELATIONS, AFFIDAVIT_UR, AFFIDAVIT_EN } from "../lib/matrimonialAffidavit";
import { CompatibilityScience, type ValueAnswers, type ScaleAnswers } from "../components/matrimonial/CompatibilityScience";
import { createMatrimonial, fetchMyMatrimonialProfiles, MatrimonialProfile, MatrimonialReference } from "../lib/matrimonialStore";
import { useSiteSettings } from "../lib/useSiteSettings";
import { PaymentInstructions } from "../components/PaymentInstructions";
import { FeeSummary, FormDialog, LegalHelpRequest, SharingDialog, SHARING_NOTICE_VERSION, type FeeQuote } from "../components/matrimonial/MatrimonialFormDialogs";
import { ReferencesFields, blankReference, referenceProblem } from "../components/matrimonial/MatrimonialSelfReferences";
import { InterestChips } from "../components/matrimonial/InterestChips";
import { useBottomBar } from "../components/matrimonial/MatrimonialTabs";
import { SearchPicker } from "../components/ui/SearchPicker";
import type { LegalRequest } from "../lib/matrimonialLegalRequest";
import { MATRIMONIAL_ALL_PAKISTAN_CITIES } from "../lib/matrimonialStructuredOptions";
import { citiesForProvince, pakistanCitiesByProvince } from "../lib/pakistanLocations";
import {
  CONTACT_PRIVACY_OPTIONS, EDUCATION_OPTIONS, EMPLOYMENT_TYPE_OPTIONS, FAMILY_SETUP_OPTIONS, IMPORTANCE_OPTIONS, INCOME_BANDS,
  MARITAL_STATUS_OPTIONS, PROFESSION_OPTIONS, RESIDENCE_STATUS_OPTIONS, SECT_OPTIONS,
} from "../lib/matrimonialOptions";
import {
  BehaviorAnswers, BehaviorKey, TimelineFlexibility, TimelineUnit, blankBehaviorAnswers, calculateMatrimonialReadiness,
  normalizeTimelineDays, parseLegacyTimeline, timelineLabel,
} from "../lib/matrimonialCompatibility";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";
const PROVINCES = Object.keys(pakistanCitiesByProvince);
const COMMON_COUNTRIES = ["Pakistan", "United Arab Emirates", "Saudi Arabia", "Qatar", "Oman", "Bahrain", "Kuwait", "United Kingdom", "United States", "Canada", "Australia", "Germany", "Other"];
const RELATIONS = ["Self", "Son", "Daughter", "Brother", "Sister", "Other family member"];
const RELATION_LABELS: Record<string,string> = { Self: "Myself · میں خود", Son: "My son · میرا بیٹا", Daughter: "My daughter · میری بیٹی", Brother: "My brother · میرا بھائی", Sister: "My sister · میری بہن", "Other family member": "Another family member · خاندان کا کوئی اور فرد" };
/** Full years on today's date, or null when the date is missing or not usable. */
const ageFrom = (dob: string): number | null => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || ""); if (!m) return null; const now = new Date(), y = now.getFullYear() - Number(m[1]) - (now.getMonth() + 1 < Number(m[2]) || (now.getMonth() + 1 === Number(m[2]) && now.getDate() < Number(m[3])) ? 1 : 0); return y >= 0 && y <= 110 ? y : null; };
const STEP_NAMES = ["Profile · تعارف","City and work · تعلیم","Family · خاندان","Your choice · پسند","Papers · کاغذات","Submit · جمع کروائیں"];
const signerFor = (relation: string) => relation === "Self" ? "Self" : relation === "Son" || relation === "Daughter" ? "Father" : relation === "Brother" || relation === "Sister" ? "Brother" : "Guardian";
const GUARDIAN_NOTICE_VERSION = "2026-12-23-v1";

type Layer = { primary: string; secondary: string; acceptable: string; importance: string };
// AEA-MAT-03: standard Pakistani rishta biodata family details (stored privately in profileData.family).
type FamilyDetails = { fatherName: string; fatherOccupation: string; motherOccupation: string; brothers: string; brothersMarried: string; sisters: string; sistersMarried: string; houseStatus: string; biradari: string; motherTongue: string; aboutMe: string; aboutFamily: string };
const blankFamily = (): FamilyDetails => ({ fatherName: "", fatherOccupation: "", motherOccupation: "", brothers: "", brothersMarried: "", sisters: "", sistersMarried: "", houseStatus: "", biradari: "Arain", motherTongue: "Punjabi", aboutMe: "", aboutFamily: "" });
const HOUSE_OPTIONS = ["", "Own house", "Rented", "Family / joint house", "Apartment (own)", "Prefer not to say"];
const TONGUE_OPTIONS = ["Punjabi", "Urdu", "Saraiki", "Pashto", "Sindhi", "English", "Other"];
type FormState = {
  profileId: string;
  shareGroup?:boolean;shareInstitution?:boolean;sharePreferences?:boolean;shareAgeRange?:boolean;page?:number; timing?:"now"|"later"; personality?:string; familyValues?:string; region?:string;
  candidatePhone?: string;
  legalAssistanceRequested?: boolean; legalRequest?: LegalRequest;
  shareChoice?: "yes"|"no"; references: MatrimonialReference[];
  family: FamilyDetails; cnicFrontUrl: string; cnicBackUrl: string;
  values: ValueAnswers; emotional: ScaleAnswers; personalityItems: ScaleAnswers;
  legalAssistanceExisting?: boolean;
  name: string; relationToCandidate: string; candidateConsent: boolean; gender: "male" | "female"; age: string; dateOfBirth: string; heightCm: string; weightKg: string; gallery: { url: string; show: "both" | "hold" }[];
  maritalStatus: string; country: string; province: string; city: string; nationality: string; residenceStatus: string;
  education: string; profession: string; employmentType: string; employerType: string; incomeBand: string; currency: string;
  contact: string; familySetup: string; sect: string; languages: string; hobbies: string; familyNotes: string; relocation: string;
  timelineValue:string; timelineUnit:TimelineUnit; timelineFlexibility:TimelineFlexibility; behaviorAnswers:BehaviorAnswers;
  photoUrl: string; additionalPhotos: string[]; paymentProofUrl: string; paymentMethod: string;
  ageMin: string; ageMax: string; ageImportance: string; heightMin: string; heightMax: string; heightImportance: string;
  educationPref: Layer; professionPref: Layer; countryPref: Layer; cityPref: Layer; maritalPref: Layer; residencePref: Layer; familyPref: Layer; sectPref: Layer; relocationPref: Layer;
  incomeMinimum: string; incomeImportance: string; partnerNotes: string;
  photoVisibility: string; contactVisibility: string; broadLocation: boolean; showHeight: boolean;
};

const blankLayer = (): Layer => ({ primary: "", secondary: "", acceptable: "", importance: "preferred" });
const blank = (): FormState => ({
  profileId: "", name: "", relationToCandidate: "Self", candidateConsent: false, gender: "male", age: "", dateOfBirth: "", heightCm: "", weightKg: "", gallery: [],
  maritalStatus: "", country: "Pakistan", province: "Punjab", city: "", nationality: "Pakistani", residenceStatus: "Pakistan Resident",
  education: "", profession: "", employmentType: "", employerType: "", incomeBand: "Prefer not to say", currency: "PKR",
  contact: "", familySetup: "", sect: "Prefer not to specify", languages: "", hobbies: "", familyNotes: "", relocation: "",
  timelineValue:"", timelineUnit:"months", timelineFlexibility:"flexible", behaviorAnswers:blankBehaviorAnswers(),
  photoUrl: "", additionalPhotos: [], paymentProofUrl: "", paymentMethod: "",
  ageMin: "", ageMax: "", ageImportance: "must", heightMin: "", heightMax: "", heightImportance: "nice to have",
  educationPref: blankLayer(), professionPref: blankLayer(), countryPref: blankLayer(), cityPref: blankLayer(), maritalPref: blankLayer(), residencePref: blankLayer(), familyPref: blankLayer(), sectPref: blankLayer(), relocationPref: blankLayer(),
  incomeMinimum: "", incomeImportance: "preferred", partnerNotes: "",
  photoVisibility: "", contactVisibility: "admin_only", broadLocation: false, showHeight: false,
  family: blankFamily(), cnicFrontUrl: "", cnicBackUrl: "",
  values: {}, emotional: {}, personalityItems: {},
  references: [blankReference(), blankReference()],
});

function splitValues(value: string) { return value.split(",").map((v) => v.trim()).filter(Boolean); }
function layerObject(v: Layer) { return { primary: splitValues(v.primary), secondary: splitValues(v.secondary), acceptable: splitValues(v.acceptable), importance: v.importance }; }
function layerFrom(data: any): Layer { return { primary: Array.isArray(data?.primary) ? data.primary.join(", ") : "", secondary: Array.isArray(data?.secondary) ? data.secondary.join(", ") : "", acceptable: Array.isArray(data?.acceptable) ? data.acceptable.join(", ") : "", importance: data?.importance || "preferred" }; }

function fromProfile(p: MatrimonialProfile): FormState {
  const profile = p.profileData || {};
  const pref = p.preferenceData || {};
  const privacy = p.privacyData || {};
  const legacyTimeline = parseLegacyTimeline(profile.marriageTimeline);
  return {
    ...blank(),candidatePhone:profile.guardian?.candidatePhone||"",legalRequest:profile.legalRequest&&typeof profile.legalRequest==="object"?profile.legalRequest:undefined,shareGroup:p.privacyData?.shareGroup===true,shareInstitution:p.privacyData?.shareInstitution===true,sharePreferences:p.privacyData?.sharePreferences===true,shareAgeRange:p.privacyData?.shareAgeRange===true,personality:profile.personality||"",familyValues:profile.familyValues||"",region:profile.region||"", legalAssistanceExisting: profile.legalAssistanceRequested === true, profileId: p.id, name: p.name || "", relationToCandidate: p.relationToCandidate || "Self", candidateConsent: Boolean(p.candidateConsent), gender: (p.gender as any) || "male", age: p.age || "", dateOfBirth: p.dateOfBirth || "", heightCm: p.heightCm ? String(p.heightCm) : "", weightKg: profile.weightKg ? String(profile.weightKg) : "", gallery: galleryOf(profile).map(({url,show})=>({url,show})),
    maritalStatus: p.maritalStatus || profile.maritalStatus || "", country: p.country || "Pakistan", province: p.province || "", city: p.city || "", nationality: p.nationality || profile.nationality || "", residenceStatus: p.residenceStatus || profile.residenceStatus || "",
    education: p.education || "", profession: p.profession || "", employmentType: p.employmentType || profile.employmentType || "", employerType: p.employerType || profile.employerType || "", incomeBand: p.incomeBand || profile.incomeBand || "Prefer not to say", currency: p.currency || "PKR",
    contact: p.contact || "", familySetup: profile.familySetup || "", sect: profile.sect || "Prefer not to specify", languages: Array.isArray(profile.languages) ? profile.languages.join(", ") : "", hobbies: profile.hobbies || "", familyNotes: profile.familyNotes || p.familyBackground || "", relocation: profile.relocation || "",
    timelineValue:profile.marriageTimelineValue?String(profile.marriageTimelineValue):legacyTimeline.value, timelineUnit:(profile.marriageTimelineUnit||legacyTimeline.unit) as TimelineUnit, timelineFlexibility:(profile.marriageTimelineFlexibility||legacyTimeline.flexibility) as TimelineFlexibility, behaviorAnswers:{...blankBehaviorAnswers(),...(profile.behavior||{})},
    photoUrl: p.photoUrl || "", additionalPhotos: p.additionalPhotos || [], paymentProofUrl: p.paymentProofUrl || "", paymentMethod: "",
    ageMin: pref.age?.min ? String(pref.age.min) : "", ageMax: pref.age?.max ? String(pref.age.max) : "", ageImportance: pref.age?.importance || "must",
    heightMin: pref.height?.min ? String(pref.height.min) : "", heightMax: pref.height?.max ? String(pref.height.max) : "", heightImportance: pref.height?.importance || "nice to have",
    educationPref: layerFrom(pref.education), professionPref: layerFrom(pref.profession), countryPref: layerFrom(pref.country), cityPref: layerFrom(pref.city), maritalPref: layerFrom(pref.maritalStatus), residencePref: layerFrom(pref.residenceStatus), familyPref: layerFrom(pref.familySetup), sectPref: layerFrom(pref.sect), relocationPref: layerFrom(pref.relocation),
    incomeMinimum: pref.income?.minimum ? String(pref.income.minimum) : "", incomeImportance: pref.income?.importance || "preferred", partnerNotes: pref.notes || "",
    photoVisibility: privacy.photoVisibility || "mutual_interest", contactVisibility: privacy.contactVisibility || "mutual_interest", broadLocation: privacy.broadLocation !== false, showHeight: privacy.showHeight !== false,
    family: { ...blankFamily(), ...(profile.family && typeof profile.family === "object" ? Object.fromEntries(Object.entries(profile.family).map(([k, v]) => [k, String(v ?? "")])) : {}) } as FamilyDetails,
    cnicFrontUrl: typeof profile.cnicFrontUrl === "string" ? profile.cnicFrontUrl : "", cnicBackUrl: typeof profile.cnicBackUrl === "string" ? profile.cnicBackUrl : "",
    values: profile.values && typeof profile.values === "object" ? profile.values : {}, emotional: profile.emotional && typeof profile.emotional === "object" ? profile.emotional : {}, personalityItems: profile.personalityItems && typeof profile.personalityItems === "object" ? profile.personalityItems : {},
  };
}

export function MatrimonialPage() {
  const [params] = useSearchParams();
  const requestedId = params.get("profileId") || "";
  return <MatrimonialForm key={requestedId || "new"} requestedId={requestedId}/>;
}

function MatrimonialForm({ requestedId }: { requestedId: string }) {
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const { settings, status: settingsStatus, refresh: refreshSettings } = useSiteSettings();
  const [form, setForm] = useState<FormState>(() => blank());
  const [initializing, setInitializing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [quote,setQuote]=useState<FeeQuote|null>(null);
  const [quoteFailed,setQuoteFailed]=useState(false),[quoteRetry,setQuoteRetry]=useState(0);
  const free=quote?.fee===0;
  const [truth,sign]=useState(false),[obligation,acceptFee]=useState(false);
  const [affidavitOpen,setAffidavitOpen]=useState(false),[signer,setSigner]=useState<{name:string;relation:string;read:boolean}>({name:"",relation:"Self",read:false});
  const setFamily=(k:keyof FamilyDetails,v:string)=>setForm(old=>({...old,family:{...old.family,[k]:v}}));
  const page=Number.isInteger(form.page)&&form.page!>=1&&form.page!<=6?form.page!:1;
  const go=(n:number)=>{setForm(old=>({...old,page:n}));window.scrollTo({top:160,behavior:"smooth"});};
  // GOV-03/04: a signature covers the facts that were signed. Changing a fact asks for a new signature;
  // moving between pages, payment timing or sharing choices does not silently remove it.
  const signedFacts=useMemo(()=>{const {page:_p,timing:_t,shareGroup:_g,shareInstitution:_i,sharePreferences:_s,shareAgeRange:_a,shareChoice:_c,broadLocation:_b,showHeight:_h,legalAssistanceRequested:_l,legalRequest:_r,paymentProofUrl:_u,paymentMethod:_m,gallery:_y,...facts}=form;return JSON.stringify(facts)},[form]);
  useEffect(()=>{sign(false)},[signedFacts]);
  useEffect(()=>{acceptFee(false)},[quote?.fee]);
  const [shareOpen,setShareOpen]=useState(false),[tried,setTried]=useState(false),[accountEmail,setAccountEmail]=useState("");
  const [refState,setRefState]=useState<"idle"|"saving"|"saved"|"failed">("idle"),[refMessage,setRefMessage]=useState("");
  const submitAfterSigning=useRef(false);
  useEffect(()=>{
    if(!authenticated)return;
    let cancelled=false;
    setQuote(null);setQuoteFailed(false);
    apiClient<FeeQuote>("/matrimonial/service-quote"+(requestedId?"?id="+encodeURIComponent(requestedId):""))
      .then(q=>{if(!cancelled)setQuote(q)}).catch(()=>{if(!cancelled){setQuote(null);setQuoteFailed(true)}});
    return ()=>{cancelled=true};
  },[authenticated,requestedId,quoteRetry]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState("");
  const [submitted, setSubmitted] = useState<MatrimonialProfile | null>(null);
  const hydrated = useRef(false);
  const loadedForm = useRef<FormState | null>(null);
  const draftRevision = useRef<string|null>(null);
  const draftBusy = useRef(false);
  const draftFailed = useRef(false);
  const submitting = useRef(false);
  const [draftInFlight,setDraftInFlight]=useState(false);
  const [draftError,setDraftError]=useState("");
  const [draftRetry,setDraftRetry]=useState(0);

  const relative=form.relationToCandidate!=="Self";
  useEffect(()=>{setSigner({name:"",relation:signerFor(form.relationToCandidate),read:false})},[form.relationToCandidate]);
  const pakistanCities = useMemo(() => form.country === "Pakistan" ? citiesForProvince(form.province) : [], [form.country, form.province]);
  const readiness = useMemo(() => calculateMatrimonialReadiness(form as any), [form]);
  const completion = readiness.overall;

  useEffect(() => {
    hydrated.current = false;
    loadedForm.current = null;
    draftRevision.current = null;
    draftFailed.current = false;
    setDraftError("");
    if (!authenticated) { setInitializing(false); return; }
    setInitializing(true);
    setErrors({});
    let cancelled = false;
    (async () => {
      try {
        const profiles = await fetchMyMatrimonialProfiles();
        if (cancelled) return;
        const existing = requestedId ? profiles.find((p) => p.id === requestedId) : undefined;
        if (requestedId && !existing) throw new Error("Requested candidate profile is not available to this account.");
        const next = existing ? fromProfile(existing) : blank();
        const draftType = `matrimonial:${requestedId || "new"}`;
        const draft = await apiClient<any>(`/forms/${encodeURIComponent(draftType)}`);
        const meta = await apiClient<any>("/matrimonial-lifecycle?action=self_meta"+(requestedId?"&profileId="+encodeURIComponent(requestedId):""),{cache:"no-store"}).catch(()=>null);
        if (cancelled) return;
        if(draft&&typeof draft.updatedAt!=="string")throw new Error("Draft revision unavailable. Reload before editing.");
        draftRevision.current=draft?.updatedAt??null;
        const draftData = draft?.data && draft.status !== "submitted" ? draft.data : null;
        if (draftData?.profileId && draftData.profileId !== requestedId) throw new Error("Saved draft does not belong to the requested candidate. Contact the office before editing.");
        const restored: FormState = draftData ? { ...next, ...draftData, behaviorAnswers:{...next.behaviorAnswers,...(draftData.behaviorAnswers||{})}, profileId: requestedId } : next;
        const filled=(list:unknown)=>Array.isArray(list)&&list.length>=2&&list.some((r:any)=>r?.name||r?.phone);
        restored.references=(filled(draftData?.references)?draftData.references:filled(meta?.references)?meta.references:[blankReference(),blankReference()]).map((r:any)=>({...blankReference(),...r}));
        if(!cancelled)setAccountEmail(typeof meta?.email==="string"?meta.email:"");
        if(cancelled)return;
        loadedForm.current = restored;
        setForm(restored);
        hydrated.current = true;
        setSaveState(existing ? "Editing existing candidate profile" : "New private candidate profile");
      } catch (e: any) {
        if (cancelled) return;
        if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setAuthenticated(false); }
        else setErrors({ form: e?.message || "Could not load the matrimonial form." });
      } finally { if (!cancelled) setInitializing(false); }
    })();
    return () => { cancelled = true; };
  }, [authenticated, requestedId]);

  useEffect(() => {
    if (!authenticated || !hydrated.current || initializing || saving || submitted || loadedForm.current === form) return;
    if(draftInFlight||draftBusy.current||draftFailed.current||submitting.current)return;
    setSaveState("Saving draft...");
    const timer = window.setTimeout(() => {
      if(draftBusy.current||draftFailed.current||submitting.current)return;
      draftBusy.current=true;setDraftInFlight(true);
      const draftType = `matrimonial:${requestedId || "new"}`;
      apiClient<{updatedAt:string}>(`/forms/${encodeURIComponent(draftType)}`, { method: "PUT", body: JSON.stringify({ data: form, expectedRevision:draftRevision.current, completion, currentStep: page, status: "incomplete", paymentStatus: form.paymentProofUrl ? "submitted" : "pending" }) })
        .then(result=>{if(typeof result.updatedAt!=="string")throw Error("Save revision missing");draftRevision.current=result.updatedAt;loadedForm.current=form;setSaveState("Draft saved securely");})
        .catch((e:any)=>{draftFailed.current=true;setDraftError(e?.status===409?"This form was changed in another tab or phone. Please load the saved copy. · یہ فارم کسی دوسری جگہ کھلا ہے، محفوظ کاپی کھولیں۔":"Your latest changes are not saved. Please check your internet and press “Save again”. · تازہ تبدیلیاں محفوظ نہیں ہوئیں، دوبارہ محفوظ کریں۔");setSaveState("Draft save paused");})
        .finally(()=>{draftBusy.current=false;setDraftInFlight(false);});
    }, 800);
    return () => window.clearTimeout(timer);
  }, [form, authenticated, initializing, saving, submitted, completion, requestedId, draftInFlight,draftRetry]);

  const set = (key: keyof FormState, value: any) => { setForm((old) => ({ ...old, [key]: value })); setErrors((old) => ({ ...old, [key]: "" })); };
  const setLayer = (key: keyof Pick<FormState, "educationPref" | "professionPref" | "countryPref" | "cityPref" | "maritalPref" | "residencePref" | "familyPref" | "sectPref" | "relocationPref">, child: keyof Layer, value: string) => setForm((old) => ({ ...old, [key]: { ...(old[key] as Layer), [child]: value } }));
  const setBehavior = (key:BehaviorKey,value:number|undefined) => setForm((old) => ({...old,behaviorAnswers:{...old.behaviorAnswers,[key]:value}}));
  const changeProvince = (province: string) => { const cities = citiesForProvince(province); setForm((old) => ({ ...old, province, city: cities.includes(old.city) ? old.city : "" })); };

  const upload = (key: "photoUrl" | "paymentProofUrl" | "cnicFrontUrl" | "cnicBackUrl") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const max = file.type.startsWith("image/") ? 12 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > max) { setErrors((old) => ({ ...old, [key]: "File is too large." })); return; }
    setUploading((old) => ({ ...old, [key]: true }));
    try { set(key, await uploadFile(file, key === "photoUrl" ? "matrimonial-photo" : key === "paymentProofUrl" ? "matrimonial-payment-proof" : "matrimonial-cnic")); }
    catch (e: any) { setErrors((old) => ({ ...old, [key]: e?.message || "Upload failed." })); }
    finally { setUploading((old) => ({ ...old, [key]: false })); e.target.value = ""; }
  };

  type Issue={key:string;page:number;text:string;ur:string};
  const findIssues=():Issue[]=>{
    const list:Issue[]=[];const add=(bad:unknown,key:string,page:number,text:string,ur:string)=>{if(bad)list.push({key,page,text,ur})};
    add(form.name.trim().length<2,"name",1,"Write the candidate's full name.","امیدوار کا پورا نام لکھیں۔");
    add(!/^\d{2,3}$/.test(form.age.trim())||Number(form.age)<18||Number(form.age)>110,"age",1,"Write the age. The candidate must be 18 or older.","عمر لکھیں۔ امیدوار کم از کم ۱۸ سال کا ہو۔");
    add(form.weightKg&&(Number(form.weightKg)<30||Number(form.weightKg)>250),"weightKg",1,"Write the weight in kg, or leave it empty.","وزن کلوگرام میں لکھیں، یا خالی چھوڑ دیں۔");
    add(!form.maritalStatus,"maritalStatus",1,"Choose the marital status.","ازدواجی حیثیت منتخب کریں۔");
    add(!/^\+?[0-9\s-]{10,20}$/.test(form.contact.trim()),"contact",1,"Write a mobile number, for example 03001234567.","موبائل نمبر لکھیں، مثلاً 03001234567۔");
    add(relative&&!/^\+?[0-9\s-]{10,20}$/.test((form.candidatePhone||"").trim()),"candidatePhone",1,"Write a phone number where the office can speak to the candidate.","وہ نمبر لکھیں جس پر دفتر امیدوار سے بات کر سکے۔");
    add(!form.city.trim(),"city",2,"Choose the city.","شہر منتخب کریں۔");
    add(form.education.trim().length<2||unresolvedOther(form.education),"education",2,"Choose the education.","تعلیم منتخب کریں۔");
    add(form.profession.trim().length<2||unresolvedOther(form.profession),"profession",2,"Choose the profession.","پیشہ منتخب کریں۔");
    for(const [key,name] of [["country","country"],["employmentType","job type"],["residenceStatus","residence status"]] as const)add(unresolvedOther(form[key]),key,2,`You chose “Other” for ${name}. Please write it.`,"آپ نے Other چنا ہے، تفصیل لکھیں۔");
    add(form.ageMin&&form.ageMax&&Number(form.ageMin)>Number(form.ageMax),"ageMax",4,"Preferred age: the second number must be bigger.","پسندیدہ عمر: دوسرا نمبر بڑا ہونا چاہیے۔");
    add(form.heightMin&&form.heightMax&&Number(form.heightMin)>Number(form.heightMax),"heightMax",4,"Preferred height: the second number must be bigger.","پسندیدہ قد: دوسرا نمبر بڑا ہونا چاہیے۔");
    add(!form.photoUrl,"photoUrl",5,"Add the candidate's photo.","امیدوار کی تصویر لگائیں۔");
    add(form.photoUrl&&!form.photoVisibility,"photoUrl",5,"Choose Agree or Not agree for the photos.","تصویروں کے لیے راضی ہوں یا راضی نہیں منتخب کریں۔");
    add(!form.cnicFrontUrl,"cnicFrontUrl",5,"Add the front of the CNIC.","شناختی کارڈ کا سامنے والا حصہ لگائیں۔");
    add(!form.cnicBackUrl,"cnicBackUrl",5,"Add the back of the CNIC.","شناختی کارڈ کا پچھلا حصہ لگائیں۔");
    const ref=referenceProblem(form.references);add(ref,"references",5,ref,"دو حوالہ جات مکمل کریں: نام، پیشہ، موبائل نمبر اور شہر۔");
    add(!quote,"quote",6,"The fee has not loaded. Press “Try again” in the fee box.","فیس معلوم نہیں ہوئی۔ فیس والے خانے میں دوبارہ کوشش کریں۔");
    add(quote&&!free&&!form.timing,"timing",6,"Choose when you will pay: now or later.","فیس ابھی دیں گے یا بعد میں، منتخب کریں۔");
    add(!form.candidateConsent,"candidateConsent",6,relative?"Tick that the candidate was asked and agrees.":"The candidate must tick the consent box.",relative?"نشان لگائیں کہ امیدوار سے پوچھ لیا ہے اور وہ راضی ہے۔":"امیدوار رضامندی کے خانے پر نشان لگائے۔");
    add(quote&&!obligation,"obligation",6,"Tick the fee agreement box.","فیس کے اقرار والے خانے پر نشان لگائیں۔");
    return list;
  };
  const allIssues=findIssues(),issues=tried&&page<=6?allIssues:[];
  // The percentage counts only what must be filled, so 100% always means the form can be submitted.
  const requiredIssues=allIssues.filter(i=>!["quote","ageMax","heightMax"].includes(i.key));
  const requiredTotal=12+(relative?1:0)+(quote&&!free?1:0)+(quote?1:0);
  const done=Math.max(0,Math.min(100,Math.round(100*(1-requiredIssues.length/requiredTotal))));
  const [visited,setVisited]=useState<Set<number>>(()=>new Set([1]));
  useEffect(()=>{setVisited(old=>old.has(page)?old:new Set([...old,page]))},[page]);
  useBottomBar();
  const err=(key:string)=>errors[key]||issues.find(i=>i.key===key)?.text;
  const validate = () => {
    const found=findIssues();
    setTried(true);setErrors({});
    if(found.length)window.setTimeout(()=>document.getElementById("form-issues")?.scrollIntoView({behavior:"smooth",block:"center"}),0);
    return found.length===0;
  };
  const showIssue=(issue:{key:string;page:number})=>{go(issue.page);window.setTimeout(()=>document.querySelector(`[data-field="${issue.key}"]`)?.scrollIntoView({behavior:"smooth",block:"center"}),350)};

  // Save order: missing items first, then the affidavit, then the sharing question, then send.
  const continueSubmit=(next:FormState,signed:boolean,by:typeof signer)=>{
    if(!signed){submitAfterSigning.current=true;setAffidavitOpen(true);return}
    if(!next.shareChoice){setShareOpen(true);return}
    void send(next,by);
  };
  const applySharing=(old:FormState,yes:boolean):FormState=>({...old,shareChoice:yes?"yes":"no",shareGroup:yes,shareInstitution:yes,shareAgeRange:yes,sharePreferences:yes,...(yes?{broadLocation:true,showHeight:true}:{})});
  const saveReferences=async(profileId:string,references:MatrimonialReference[])=>{
    setRefState("saving");setRefMessage("");
    try{await apiClient<any>("/matrimonial-lifecycle",{method:"POST",body:JSON.stringify({action:"self_sync_profile",profileId,references})});setRefState("saved")}
    catch(e:any){setRefState("failed");setRefMessage(e?.message||"")}
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!hydrated.current || initializing || saving || !validate()) return;
    continueSubmit(form,truth,signer);
  };
  const send = async (form: FormState, signer: {name:string;relation:string;read:boolean}) => {
    if(submitting.current)return;
    submitting.current=true;
    setSaving(true); setErrors({});
    for(let i=0;i<100&&draftBusy.current;i++)await new Promise(r=>window.setTimeout(r,150));
    if(draftBusy.current||draftFailed.current){
      submitting.current=false;setSaving(false);
      setErrors({form:"Your latest changes are not saved yet. Press “Save again” above, then submit. · پہلے اوپر “Save again” دبائیں، پھر جمع کریں۔"});
      window.scrollTo({top:120,behavior:"smooth"});return;
    }
    const timelineDays = normalizeTimelineDays(form.timelineValue,form.timelineUnit);
    const profileData = {
      declaration:{timing:free?"now":form.timing,fee:quote?.fee,truth,obligation,affidavit:{version:AFFIDAVIT_VERSION,signerName:signer.name.trim(),relation:signer.relation,accepted:true}},
      family:form.family,cnicFrontUrl:form.cnicFrontUrl,cnicBackUrl:form.cnicBackUrl,
      values:form.values,emotional:form.emotional,personalityItems:form.personalityItems,
      personality:form.personality,familyValues:form.familyValues,region:form.region,
      ...(/^\d{2,3}$/.test(form.weightKg)?{weightKg:Number(form.weightKg)}:{}),
      familySetup: form.familySetup, sect: form.sect, languages: splitValues(form.languages), hobbies: form.hobbies, familyNotes: form.familyNotes,
      relocation: form.relocation, employmentType: form.employmentType, employerType: form.employerType, incomeBand: form.incomeBand, nationality: form.nationality, residenceStatus: form.residenceStatus,
      marriageTimeline:timelineLabel(form.timelineValue,form.timelineUnit,form.timelineFlexibility), marriageTimelineValue:Number(form.timelineValue||0)||undefined, marriageTimelineUnit:form.timelineUnit, marriageTimelineDays:timelineDays||undefined, marriageTimelineFlexibility:form.timelineFlexibility,
      behavior:form.behaviorAnswers,
      ...(form.relationToCandidate!=="Self"?{guardian:{candidatePhone:(form.candidatePhone||"").trim(),candidateInformed:true,noticeVersion:GUARDIAN_NOTICE_VERSION}}:{}),
      ...((form.legalAssistanceRequested??form.legalAssistanceExisting)&&form.legalRequest?{legalRequest:form.legalRequest}:{}),
    };
    const preferenceData = {
      age: { min: Number(form.ageMin || 0) || undefined, max: Number(form.ageMax || 0) || undefined, importance: form.ageImportance },
      height: { min: Number(form.heightMin || 0) || undefined, max: Number(form.heightMax || 0) || undefined, importance: form.heightImportance },
      education: layerObject(form.educationPref), profession: layerObject(form.professionPref), country: layerObject(form.countryPref), city: layerObject(form.cityPref),
      maritalStatus: layerObject(form.maritalPref), residenceStatus: layerObject(form.residencePref), familySetup: layerObject(form.familyPref), sect: layerObject(form.sectPref), relocation: layerObject(form.relocationPref),
      income: { minimum: Number(form.incomeMinimum || 0) || undefined, importance: form.incomeImportance }, notes: form.partnerNotes,
    };
    const familyBackground = [`Family setup: ${form.familySetup || "Not specified"}`, form.sect && form.sect !== "Prefer not to specify" ? `Sect: ${form.sect}` : "", form.familyNotes].filter(Boolean).join(" | ");
    const requirements = [`Age: ${form.ageMin || "Any"}-${form.ageMax || "Any"}`, form.educationPref.primary ? `Education priority: ${form.educationPref.primary}` : "", form.professionPref.primary ? `Profession priority: ${form.professionPref.primary}` : "", form.partnerNotes].filter(Boolean).join(" | ");
    try {
      const saved = await createMatrimonial({
        profileId: form.profileId || undefined, name: form.name.trim(), gender: form.gender, age: form.age, dateOfBirth: form.dateOfBirth || undefined,
        heightCm: form.heightCm ? Number(form.heightCm) : null, maritalStatus: form.maritalStatus, country: form.country, province: form.country === "Pakistan" ? form.province : form.province || undefined, city: form.city,
        nationality: form.nationality, residenceStatus: form.residenceStatus, education: form.education, profession: form.profession, employmentType: form.employmentType, employerType: form.employerType,
        incomeBand: form.incomeBand, currency: form.currency, contact: form.contact.trim(), relationToCandidate: form.relationToCandidate,
        familyBackground, requirements, profileData, preferenceData,
        legalAssistanceRequested: form.legalAssistanceRequested,
        privacyData: { sharingAnswer:{answer:form.shareChoice,noticeVersion:SHARING_NOTICE_VERSION,at:new Date().toISOString()},shareGroup:!!form.shareGroup,shareInstitution:!!form.shareInstitution,sharePreferences:!!form.sharePreferences,shareAgeRange:!!form.shareAgeRange,profileVisibility: "matches_only", photoVisibility: form.photoVisibility||"admin_only", contactVisibility: form.contactVisibility, broadLocation: form.broadLocation, showHeight: form.showHeight },
        candidateConsent: form.relationToCandidate === "Self" && form.candidateConsent, applicationSource: form.relationToCandidate === "Self" ? "self_service" : "guardian_service",
        photoUrl: form.photoUrl, gallery: (form.gallery||[]).map(({url})=>({url,show:form.photoVisibility==="mutual_interest"?"both":"hold"})), additionalPhotos: form.additionalPhotos, paymentProofUrl: form.paymentProofUrl || undefined,
      });
      setSubmitted(saved);
      void saveReferences(saved.id,form.references);
      setSaveState("Submitted for review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) { setErrors({ form: e?.message || "The profile could not be submitted." }); window.scrollTo({ top: 250, behavior: "smooth" }); }
    finally { submitting.current=false;setSaving(false); }
  };

  if (!authenticated) return <div><PageHeader title="Matrimonial Candidate Profile" subtitle="Private verified registration" breadcrumb={["Home", "Matrimonial", "Profile"]}/><section style={{ maxWidth: 520, margin: "46px auto", padding: "0 20px" }}><div style={card}><LockKeyhole size={32} color={GOLD}/><h2 style={title}>Verify your account</h2><p style={muted}>Sign in with a verified email before entering private matrimonial information.</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/></div></section></div>;
  if (initializing) return <div><PageHeader title="Matrimonial Candidate Profile" breadcrumb={["Home", "Matrimonial", "Profile"]}/><div style={{ minHeight: 300, display: "grid", placeItems: "center", color: "#3d4c44" }}><Loader2 className="spin"/> Loading secure form...</div></div>;
  if (!hydrated.current) return <div><PageHeader title="Matrimonial Help Desk" breadcrumb={["Home", "Matrimonial"]}/><section style={{ maxWidth: 600, margin: "40px auto", padding: "0 20px" }}><div role="alert" style={errorBox}>{errors.form || "The secure draft could not be loaded. Your saved data has not been replaced."}</div><button type="button" style={primaryButton} onClick={() => window.location.reload()}>Retry / دوبارہ کوشش کریں</button></section></div>;
  if (submitted) return <div><PageHeader title="Profile Submitted" subtitle="Private matrimonial application" breadcrumb={["Home", "Matrimonial"]}/><section style={{ maxWidth: 680, margin: "52px auto", padding: "0 20px" }}><div style={{ ...card, textAlign: "center" }}><CheckCircle size={48} color={GREEN}/><h2 style={title}>Candidate profile received</h2><p style={muted}>Reference <strong>{submitted.profileCode}</strong>. The office will now match the CNIC with your form. You will see the result on your Matrimonial page. <span lang="ur" dir="rtl" style={{display:"block",fontSize:18}}>آپ کا فارم موصول ہو گیا ہے۔ اب دفتر اس کی جانچ کرے گا۔</span></p>{refState==="saving"&&<p role="status" style={muted}>Saving your two references…</p>}{refState==="saved"&&<p role="status" style={muted}>Your references are saved. · حوالہ جات محفوظ ہو گئے۔</p>}{refState==="failed"&&<div role="alert" style={errorBox}>Your file is saved, but the references are not. {refMessage}<div><button type="button" style={primaryButton} onClick={()=>saveReferences(submitted.id,form.references)}>Save references again</button></div></div>}<section style={{textAlign:"left",margin:"16px 0"}}><ProtectedSummaryActions autoPrepare endpoint={"/matrimonial/mine/"+encodeURIComponent(submitted.id)+"/submission-summary"}/></section><div style={{ display: "flex", gap: 9, justifyContent: "center", flexWrap: "wrap", marginTop: 18 }}><Link to="/matrimonial" style={secondaryLink}>Matrimonial Dashboard</Link><button onClick={() => window.print()} style={primaryButton}><Save size={14}/> Print / Save Record</button></div></div></section></div>;

  return <div className="aea-form-page">
    <PageHeader title={form.profileId ? "Edit Candidate Profile" : "Create Candidate Profile"} subtitle="Private form · نجی فارم" breadcrumb={["Home", "Matrimonial", form.profileId ? "Edit Profile" : "New Profile"]}/>
    <section style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 20px 72px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}><Link to="/matrimonial" style={{ color: GREEN, textDecoration: "none", fontWeight: 800, fontSize: 16, display: "inline-flex", alignItems: "center", gap: 5 }}><ArrowLeft size={14}/> Dashboard</Link><span role="status" className="aea-save-status">{saveState}</span></div>
      {draftError&&<div role="alert" style={errorBox}>{draftError}<div><button type="button" style={primaryButton} onClick={()=>{draftFailed.current=false;setDraftError("");setDraftRetry(v=>v+1);}}>Save again · دوبارہ محفوظ کریں</button> <button type="button" style={primaryButton} onClick={()=>{if(window.confirm("Reload saved data? Unsaved changes on this screen may be lost."))window.location.reload()}}>Load saved copy</button></div></div>}
      <button type="button" style={secondaryLink} onClick={async()=>{
        const url=location.origin+"/matrimonial/new";
        try{if(navigator.share)await navigator.share({title:"Matrimonial Help Desk",url});
        else {await navigator.clipboard.writeText(url);setSaveState("Blank form link copied")}}
        catch{setSaveState("Sharing cancelled or unavailable")}
      }}>Share blank registration link · خالی فارم شیئر کریں</button>
      <details style={{...detailsBox,background:"white",marginTop:12}}><summary style={summaryStyle}>Profile completeness · تفصیل</summary><ReadinessPanel readiness={readiness} title="Your Profile & Match Readiness"/></details>
      <div style={{ background: "#f0f7f3", border: "1px solid #d7e7dc", borderRadius: 11, padding: 13, marginBottom: 16, display: "flex", gap: 9 }}><ShieldCheck size={18} color={GREEN}/><div style={{ color: "#3d4c44", fontSize: 16, lineHeight: 1.65 }}><strong>Your privacy:</strong> your name, photo and phone number are never shown to the public. The other family sees them only when both sides agree.<span lang="ur" dir="rtl" style={{display:"block",fontSize:18,lineHeight:1.9}}>آپ کا نام، تصویر اور نمبر عوام کو نہیں دکھایا جاتا۔ دوسری فیملی کو صرف دونوں طرف کی رضامندی سے دیا جاتا ہے۔</span></div></div>
      {errors.form && <div role="alert" style={errorBox}>{errors.form}</div>}
      <form className="mat-registration-form" noValidate onSubmit={e=>{if(page===6)void submit(e);else e.preventDefault()}} style={card}>
        <div className="mat-progress">
          <p role="progressbar" aria-label="Registration progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done} style={{margin:"0 0 8px",fontSize:18,color:"#1f2b24",fontWeight:700,textAlign:"center"}}><span style={{color:GREEN,fontSize:24}}>{done}%</span> complete · مکمل</p>
          <nav aria-label="Registration steps" className="mat-steps">
            {STEP_NAMES.map((name,i)=>{const left=requiredIssues.filter(x=>x.page===i+1).length;return <button key={i} type="button" aria-current={page===i+1?"step":undefined} aria-label={`Step ${i+1}: ${name}${left?`, ${left} left`:""}`} onClick={()=>go(i+1)}><i aria-hidden="true" data-done={left===0&&(visited.has(i+1)||done===100)?"true":undefined}/><span>{i+1}. {name}</span></button>})}
          </nav>
          <p className="mat-step-now" style={{color:GREEN,fontWeight:700,fontSize:16,margin:"8px 0 0"}}>Step {page} of 6: {STEP_NAMES[page-1]}</p>
        </div>
        <div hidden={page!==1}>
        <Section n="1" title="About the candidate · امیدوار" subtitle="Boxes with a star (*) must be filled."/>
        <div className="grid2" style={grid2}>
          <Field label="Who is this form for? *" why="فارم کس کے رشتے کے لیے ہے؟ اپنے لیے ہو تو Myself چنیں۔"><select disabled={!!requestedId} style={input} value={form.relationToCandidate} onChange={(e) => { const relation=e.target.value; setForm(old=>({...old,relationToCandidate:relation,candidateConsent:false,...(relation==="Daughter"||relation==="Sister"?{gender:"female" as const}:relation==="Son"||relation==="Brother"?{gender:"male" as const}:{})})); }}>{RELATIONS.map((x) => <option key={x} value={x}>{RELATION_LABELS[x]}</option>)}</select></Field>
          {relative&&<div style={{gridColumn:"1 / -1",background:"#fff8e6",border:"1px solid #e0c476",borderRadius:9,padding:14,fontSize:16,lineHeight:1.65,color:"#3b3113"}}><strong>You can fill and submit this form yourself.</strong> No email or code from the candidate is needed. Please ask the candidate first. At the end you will confirm, under your own name, that the candidate agrees.<span lang="ur" dir="rtl" style={{display:"block",fontSize:18,lineHeight:1.9}}>آپ یہ فارم خود بھر کر جمع کروا سکتے ہیں۔ امیدوار کی ای میل یا کوڈ نہیں چاہیے۔ پہلے امیدوار سے ضرور پوچھ لیں۔ آخر میں آپ اپنے نام سے اقرار کریں گے کہ امیدوار راضی ہے۔</span></div>}
          <Field k="name" label="Candidate's full name * · پورا نام" error={err("name")}><input autoComplete="name" style={inputError(err("name"))} value={form.name} onChange={(e) => set("name", e.target.value)}/></Field>
          <Field label="Boy or girl *"><select style={input} value={form.gender} onChange={(e) => set("gender", e.target.value)}><option value="male">Male · لڑکا</option><option value="female">Female · لڑکی</option></select></Field>
          <Field label="Date of birth · تاریخِ پیدائش" why="تاریخ لکھیں تو عمر خود آ جائے گی۔ تاریخ یاد نہ ہو تو صرف عمر لکھ دیں۔"><input type="date" max={new Date().toISOString().slice(0,10)} style={input} value={form.dateOfBirth} onChange={e=>{const dob=e.target.value,years=ageFrom(dob);setForm(old=>({...old,dateOfBirth:dob,...(years===null?{}:{age:String(years)})}))}}/></Field>
          <Field k="age" label="Age * · عمر" error={err("age")}><input readOnly={ageFrom(form.dateOfBirth)!==null} type="number" min={18} max={80} style={inputError(err("age"))} value={form.age} onChange={(e) => set("age", e.target.value)}/></Field>
          <Field k="maritalStatus" label="Marital status * · ازدواجی حیثیت" error={err("maritalStatus")} why="درست حیثیت لکھنا ضروری ہے۔ آخر میں اقرار نامے میں بھی یہی بات ہوگی۔"><select style={inputError(err("maritalStatus"))} value={form.maritalStatus} onChange={e=>set("maritalStatus",e.target.value)}><option value="">Select</option>{MARITAL_STATUS_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></Field>
          <Field label="Height · قد (ft / in)"><HeightFeetInches value={form.heightCm} onChange={v=>set("heightCm",v)}/></Field>
          <Field k="weightKg" label="Weight in kg (optional) · وزن" error={err("weightKg")}><input inputMode="numeric" maxLength={3} style={inputError(err("weightKg"))} value={form.weightKg||""} onChange={e=>set("weightKg",e.target.value.replace(/\D/g,""))}/></Field>
          <Field k="contact" label={relative?"Your mobile / WhatsApp number *":"Mobile / WhatsApp number *"} why="صرف دفتر رابطے کے لیے استعمال کرے گا۔ عوام کو نہیں دکھایا جاتا۔" error={err("contact")}><input inputMode="tel" style={inputError(err("contact"))} value={form.contact} onChange={(e) => set("contact", e.target.value)}/></Field>
          {relative&&<Field k="candidatePhone" label="Candidate's phone number *" error={err("candidatePhone")} why="ضرورت پڑنے پر دفتر اس نمبر پر بات کرے گا۔ امیدوار کا اپنا فون نہ ہو تو گھر کا نمبر لکھیں۔"><input inputMode="tel" style={inputError(err("candidatePhone"))} value={form.candidatePhone||""} onChange={e=>set("candidatePhone",e.target.value)}/></Field>}
        </div>
        <FeeSummary quote={quote} failed={quoteFailed} onRetry={()=>setQuoteRetry(n=>n+1)}/>
        </div><div hidden={page!==2}>
        <Section n="2" title="City, education and work · شہر، تعلیم، کام" subtitle="Where the candidate lives, studied and works."/>
        <div className="grid2" style={grid2}>
          <Field k="country" label="Country" error={err("country")}><SearchPicker keepOrder label="Country" title="Country · ملک" value={form.country} options={COMMON_COUNTRIES.filter(x=>x!=="Other")} invalid={!!err("country")} onChange={v=>set("country",v.slice(0,100))}/></Field>
          {form.country === "Pakistan" ? <Field label="Province / Region"><select style={input} value={form.province} onChange={(e) => changeProvince(e.target.value)}>{PROVINCES.map((x) => <option key={x}>{x}</option>)}</select></Field> : <Field label="State / Province"><input style={input} value={form.province} onChange={(e) => set("province", e.target.value)}/></Field>}
          <Field k="city" label="City * · شہر" error={err("city")} why="شہر کے پہلے چند حروف لکھیں، فہرست خود چھوٹی ہو جائے گی۔ شہر نہ ملے تو نام لکھ کر منتخب کریں۔">{form.country === "Pakistan" ? <SearchPicker label="City" value={form.city} options={pakistanCities} invalid={!!err("city")} onChange={v=>set("city",v)}/> : <input style={inputError(err("city"))} value={form.city} onChange={(e) => set("city", e.target.value)}/>}</Field>
          <Field label="Nationality" why="کس ملک کے شہری ہیں؟"><input style={input} value={form.nationality} onChange={(e) => set("nationality", e.target.value)}/></Field>
          <Field k="residenceStatus" label="Residence / Visa Status" error={err("residenceStatus")}><OtherChoice label="residenceStatus" value={form.residenceStatus} options={RESIDENCE_STATUS_OPTIONS} onChange={v=>set("residenceStatus",v)} maxLength={120}/></Field>
          <Field k="education" label="Education *" error={err("education")}><SearchPicker keepOrder label="Education" title="Education · تعلیم" value={form.education} options={EDUCATION_OPTIONS.filter(x=>x!=="Other")} invalid={!!err("education")} onChange={v=>set("education",v.slice(0,150))}/></Field>
          <Field k="profession" label="Profession / Sector *" error={err("profession")}><SearchPicker keepOrder label="Profession" title="Profession · پیشہ" value={form.profession} options={PROFESSION_OPTIONS.filter(x=>x!=="Other")} invalid={!!err("profession")} onChange={v=>set("profession",v.slice(0,150))}/></Field>
          <Field k="employmentType" label="Employment Type" error={err("employmentType")}><OtherChoice label="employmentType" value={form.employmentType} options={EMPLOYMENT_TYPE_OPTIONS} onChange={v=>set("employmentType",v)} maxLength={120}/></Field>
          <Field label="Employer / Organization Type" why="کس طرح کے ادارے میں کام کرتے ہیں؟ مثلاً سرکاری، نجی یا اپنا کاروبار۔"><input placeholder="Government department, private company, own business, university..." style={input} value={form.employerType} onChange={(e) => set("employerType", e.target.value)}/></Field>
          <Field label="Monthly income (optional)" why="صرف مناسب رشتہ ڈھونڈنے کے لیے۔ بتانا نہ چاہیں تو Prefer not to say رہنے دیں۔"><select style={input} value={form.incomeBand} onChange={(e) => set("incomeBand", e.target.value)}>{INCOME_BANDS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Currency"><select style={input} value={form.currency} onChange={(e) => set("currency", e.target.value)}>{["PKR","AED","SAR","QAR","OMR","BHD","KWD","GBP","USD","CAD","AUD","EUR"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        </div>

        </div><div hidden={page!==3}>
        <Section n="3" title="Family and marriage plans · خاندان" subtitle="These answers help us find a suitable family. You may skip what you do not want to answer."/>
        <div className="grid2" style={grid2}>
          <Field label="Family Setup" why="خاندان الگ رہتا ہے (Nuclear) یا سب مل کر (Joint)؟"><select style={input} value={form.familySetup} onChange={(e) => set("familySetup", e.target.value)}><option value="">Select</option>{FAMILY_SETUP_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Sect (optional)" why="اختیاری ہے۔ بعض خاندان اسی بنیاد پر رشتہ دیکھتے ہیں۔"><select style={input} value={form.sect} onChange={(e) => set("sect", e.target.value)}>{SECT_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Languages" why="گھر میں کون سی زبانیں بولتے ہیں؟ اس سے ایسا خاندان ملتا ہے جس سے بات چیت آسان ہو۔ ایک سے زیادہ چن سکتے ہیں۔"><input placeholder="Urdu, Punjabi, English" style={input} value={form.languages} onChange={(e) => set("languages", e.target.value)}/></Field>
          <Field label="Relocation Preference" why="شادی کے بعد کیا دوسرے شہر یا ملک میں رہنے پر راضی ہیں؟ جہاں راضی ہیں وہ جگہ چنیں۔"><input placeholder="Open to Lahore / Pakistan / Gulf / overseas..." style={input} value={form.relocation} onChange={(e) => set("relocation", e.target.value)}/></Field>
          <TimelineField value={form.timelineValue} unit={form.timelineUnit} flexibility={form.timelineFlexibility} onValue={v=>set("timelineValue",v)} onUnit={v=>set("timelineUnit",v)} onFlexibility={v=>set("timelineFlexibility",v)}/>
          <div style={{gridColumn:"1 / -1"}}><Field label="Hobbies / Interests" why="فارغ وقت میں کیا پسند ہے؟ ملتے جلتے شوق والا رشتہ ڈھونڈنے میں مدد ملتی ہے۔"><InterestChips value={form.hobbies} onChange={v=>set("hobbies",v)}/></Field></div>
          <div style={{ gridColumn: "span 2" }}><Field label="Family Notes" why="خاندان کے بارے میں کوئی اور بات جو دفتر کو معلوم ہونی چاہیے۔"><textarea rows={3} style={{ ...input, resize: "vertical" }} value={form.familyNotes} onChange={(e) => set("familyNotes", e.target.value)}/></Field></div>
        </div>
        <h3 style={subHead}>Family details · خاندانی معلومات</h3>
        <div className="grid2" style={grid2}>
          <Field label="Father's name · والد کا نام"><input style={input} value={form.family.fatherName} onChange={e=>setFamily("fatherName",e.target.value)}/></Field>
          <Field label="Father's occupation · والد کا پیشہ"><input style={input} placeholder="Business, government service, retired..." value={form.family.fatherOccupation} onChange={e=>setFamily("fatherOccupation",e.target.value)}/></Field>
          <Field label="Mother's occupation · والدہ کا پیشہ"><input style={input} placeholder="Housewife, teacher..." value={form.family.motherOccupation} onChange={e=>setFamily("motherOccupation",e.target.value)}/></Field>
          <Field label="Biradari / caste · برادری"><input style={input} value={form.family.biradari} onChange={e=>setFamily("biradari",e.target.value)}/></Field>
          <Field label="Brothers (total / married) · بھائی"><div style={{display:"flex",gap:8}}><input aria-label="Total brothers" inputMode="numeric" style={input} placeholder="Total" value={form.family.brothers} onChange={e=>setFamily("brothers",e.target.value.replace(/\D/g,"").slice(0,2))}/><input aria-label="Married brothers" inputMode="numeric" style={input} placeholder="Married" value={form.family.brothersMarried} onChange={e=>setFamily("brothersMarried",e.target.value.replace(/\D/g,"").slice(0,2))}/></div></Field>
          <Field label="Sisters (total / married) · بہنیں"><div style={{display:"flex",gap:8}}><input aria-label="Total sisters" inputMode="numeric" style={input} placeholder="Total" value={form.family.sisters} onChange={e=>setFamily("sisters",e.target.value.replace(/\D/g,"").slice(0,2))}/><input aria-label="Married sisters" inputMode="numeric" style={input} placeholder="Married" value={form.family.sistersMarried} onChange={e=>setFamily("sistersMarried",e.target.value.replace(/\D/g,"").slice(0,2))}/></div></Field>
          <Field label="House · رہائش"><select style={input} value={form.family.houseStatus} onChange={e=>setFamily("houseStatus",e.target.value)}>{HOUSE_OPTIONS.map(x=><option key={x} value={x}>{x||"Select"}</option>)}</select></Field>
          <Field label="Mother tongue · مادری زبان"><select style={input} value={form.family.motherTongue} onChange={e=>setFamily("motherTongue",e.target.value)}>{TONGUE_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></Field>
          <div style={{gridColumn:"1 / -1"}}><Field label="About me · اپنے بارے میں"><textarea rows={3} maxLength={600} style={{...input,resize:"vertical"}} placeholder="Education, work, nature, interests — no phone numbers or addresses." value={form.family.aboutMe} onChange={e=>setFamily("aboutMe",e.target.value)}/></Field></div>
          <div style={{gridColumn:"1 / -1"}}><Field label="About my family · خاندان کے بارے میں"><textarea rows={3} maxLength={600} style={{...input,resize:"vertical"}} value={form.family.aboutFamily} onChange={e=>setFamily("aboutFamily",e.target.value)}/></Field></div>
        </div>
        <p style={{...muted,marginTop:8}}>Family details are private. They are shared with the other family only after both sides accept the interest.</p>
        <CompatibilityScience values={form.values} emotional={form.emotional} personality={form.personalityItems} onValues={v=>set("values",v)} onEmotional={v=>set("emotional",v)} onPersonality={v=>set("personalityItems",v)}/>
        <div style={{marginTop:11}}><BehaviorQuestionnaire answers={form.behaviorAnswers} onChange={setBehavior}/></div>

        <details style={detailsBox}><summary style={summaryStyle}>Family values and personality · اختیاری</summary>
          <Field label="Household, values and responsibilities"><textarea style={input} maxLength={500} value={form.familyValues||""} onChange={e=>set("familyValues",e.target.value)}/></Field>
          <Field label="Personality, communication and goals"><textarea style={input} maxLength={500} value={form.personality||""} onChange={e=>set("personality",e.target.value)}/></Field>
          <p>Keep medical and identifying information out of this introduction.</p></details>
        </div><div hidden={page!==4}>
        <Section n="4" title="What you want in a partner · آپ کی پسند" subtitle="Tell us what you want in a partner. First choice, second choice, and what is also acceptable."/>
        <Field label="Preferred region · مطلوبہ علاقہ"><select style={input} value={form.region||""} onChange={e=>set("region",e.target.value)}>{["","All Pakistan","All Punjab","Selected cities","Overseas","No preference"].map(v=><option key={v} value={v}>{v||"Select"}</option>)}</select></Field>
        <div className="grid2" style={grid2}>
          <RangePreference title="Preferred Age" min={form.ageMin} max={form.ageMax} importance={form.ageImportance} onMin={(v:string) => set("ageMin", v)} onMax={(v:string) => set("ageMax", v)} onImportance={(v:string) => set("ageImportance", v)} k="ageMax" error={err("ageMax")}/>
          <RangePreference title="Preferred Height (cm)" min={form.heightMin} max={form.heightMax} importance={form.heightImportance} onMin={(v:string) => set("heightMin", v)} onMax={(v:string) => set("heightMax", v)} onImportance={(v:string) => set("heightImportance", v)} k="heightMax" error={err("heightMax")}/>
        </div>
        <PreferenceLayer title="Education" value={form.educationPref} onChange={(k,v) => setLayer("educationPref", k, v)} hint="For example: first MBA, then BS"/>
        <PreferenceLayer title="Profession" value={form.professionPref} onChange={(k,v) => setLayer("professionPref", k, v)} hint="For example: government job, business, teaching"/>
        <PreferenceLayer title="Country" value={form.countryPref} onChange={(k,v) => setLayer("countryPref", k, v)} hint="Pakistan, UAE, UK etc."/>
        <PreferenceLayer title="City" value={form.cityPref} cities={MATRIMONIAL_ALL_PAKISTAN_CITIES} onChange={(k,v) => setLayer("cityPref", k, v)} hint="Lahore, Faisalabad, Islamabad etc."/>
        <details style={detailsBox}><summary style={summaryStyle}><ChevronDown size={14}/>More matching criteria · مزید میچنگ شرائط</summary><PreferenceLayer title="Marital Status" value={form.maritalPref} onChange={(k,v) => setLayer("maritalPref", k, v)}/><PreferenceLayer title="Residence Status" value={form.residencePref} onChange={(k,v) => setLayer("residencePref", k, v)}/><PreferenceLayer title="Family Setup" value={form.familyPref} onChange={(k,v) => setLayer("familyPref", k, v)}/><PreferenceLayer title="Sect" value={form.sectPref} onChange={(k,v) => setLayer("sectPref", k, v)}/><PreferenceLayer title="Relocation" value={form.relocationPref} onChange={(k,v) => setLayer("relocationPref", k, v)}/><div className="grid2" style={grid2}><Field label="Minimum Monthly Income"><input inputMode="numeric" style={input} value={form.incomeMinimum} onChange={(e) => set("incomeMinimum", e.target.value.replace(/[^0-9]/g, ""))}/></Field><Importance value={form.incomeImportance} onChange={(v) => set("incomeImportance", v)}/></div></details>
        <Field label="Other Partner Expectations"><textarea rows={3} style={{ ...input, resize: "vertical" }} value={form.partnerNotes} onChange={(e) => set("partnerNotes", e.target.value)} placeholder="Add expectations that are not covered by structured criteria."/></Field>

        </div><div hidden={page!==5}>
        <Section n="5" title="Photo, CNIC and references · تصویر اور کاغذات" subtitle="Papers are for the office only. Photos are never public."/>
        <div data-field="photoUrl" data-error={err("photoUrl")?"true":undefined} style={{marginBottom:18}}><strong style={{color:GREEN,fontSize:18}}>Candidate photos * · تصویریں</strong><p lang="ur" dir="rtl" style={{fontSize:18,lineHeight:1.9,color:"#2f3d35",margin:"4px 0 10px"}}>ایک ہی بار میں پانچ تک تصویریں چن سکتے ہیں۔ پہلی تصویر چہرے کی صاف تصویر ہو۔</p>
          <PhotoSet name="photo-agree" photos={[...(form.photoUrl?[form.photoUrl]:[]),...(form.gallery||[]).map(g=>g.url)]} agree={form.photoVisibility===""?null:form.photoVisibility==="mutual_interest"}
            onPhotos={change=>setForm(old=>{const next=change([...(old.photoUrl?[old.photoUrl]:[]),...(old.gallery||[]).map(g=>g.url)]);return {...old,photoUrl:next[0]||"",gallery:next.slice(1).map(url=>({url,show:"both" as const}))};})}
            onAgree={yes=>set("photoVisibility",yes?"mutual_interest":"admin_only")}/>
          {err("photoUrl")&&<div style={{color:"#b91c1c",fontSize:16,marginTop:6}}>{err("photoUrl")}</div>}</div>
        <div className="grid2" style={grid2}>
          <Field label="Who can get the phone number?" why="نمبر صرف دفتر کے پاس رہے، یا دونوں خاندان راضی ہوں تو دوسری فیملی کو بھی ملے؟"><select style={input} value={form.contactVisibility} onChange={(e) => set("contactVisibility", e.target.value)}>{CONTACT_PRIVACY_OPTIONS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></Field>
          <Toggle label="Show my city to possible matches · شہر دکھائیں" checked={form.broadLocation} onChange={(v) => set("broadLocation", v)}/>
          <Toggle label="Show my height and weight to possible matches · قد اور وزن دکھائیں" checked={form.showHeight} onChange={(v) => set("showHeight", v)}/>
          <UploadBox title="CNIC / B-Form — front * · شناختی کارڈ (سامنے)" value={form.cnicFrontUrl} loading={Boolean(uploading.cnicFrontUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("cnicFrontUrl")} k="cnicFrontUrl" camera="environment" error={err("cnicFrontUrl")}/>
          <UploadBox title="CNIC / B-Form — back * · شناختی کارڈ (پیچھے)" value={form.cnicBackUrl} loading={Boolean(uploading.cnicBackUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("cnicBackUrl")} k="cnicBackUrl" camera="environment" error={err("cnicBackUrl")}/>


        </div>
        <p style={{...muted,marginTop:14}}>The office uses the CNIC only to check identity. It is never shown to anyone else.</p>
        <div style={{ marginTop: 12 }}><MultiImageUpload label="Other documents — education certificates, etc. (private) · دیگر دستاویزات / تعلیمی اسناد" images={form.additionalPhotos} onChange={(images) => set("additionalPhotos", images)}/></div>


        <div data-field="references"><ReferencesFields email={accountEmail} refs={form.references} error={err("references")} onChange={refs=>set("references",refs)}/></div>
        <LegalHelpRequest requested={form.legalAssistanceRequested ?? form.legalAssistanceExisting ?? false} value={form.legalRequest} onChange={(yes,v)=>setForm(old=>({...old,legalAssistanceRequested:yes,legalRequest:v}))}/>
        </div><div hidden={page!==6}>
        <Section n="6" title="Check and submit · چیک کریں اور جمع کروائیں" subtitle="Read your answers. Press a button below to change anything."/>
        <section style={{border:"1px solid #dce6df",borderRadius:10,padding:16,margin:"14px 0"}}>
          <h3 style={{color:GREEN,margin:"0 0 12px"}}>Your answers · آپ کے جوابات</h3>
          <div className="grid2" style={grid2}>{[["Candidate name",form.name],["Age",form.age],["Marital status",form.maritalStatus],["Mobile",form.contact],["Location",[form.city,form.province,form.country].filter(Boolean).join(", ")],["Education",form.education],["Profession",form.profession],["Employment",form.employmentType],["Organization type",form.employerType]].map(([label,value])=><div key={label} style={{background:"#f4f8f4",padding:12,borderRadius:8,overflowWrap:"anywhere"}}><span style={{color:"#3d4c44",fontSize:16}}>{label}</span><div style={{fontWeight:700,marginTop:4}}>{value||"Not filled · خالی"}</div></div>)}</div>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:12}}>{["Profile","Career","Family","Preferences","Privacy"].map((label,i)=><button key={label} type="button" style={secondaryLink} onClick={()=>go(i+1)}>Change {label}</button>)}</div>
        </section>
        <div data-field="quote"><FeeSummary quote={quote} failed={quoteFailed} onRetry={()=>setQuoteRetry(n=>n+1)}/></div>
        {quote&&!free&&<fieldset data-field="timing" style={{border:`1px solid ${err("timing")?"#dc2626":"#b9cfc1"}`,borderRadius:11,padding:14,minWidth:0}}><legend style={{fontSize:18,fontWeight:800,color:GREEN,padding:"0 6px"}}>When will you pay? * · فیس کب دیں گے؟</legend>
        {err("timing")&&<p role="alert" style={{color:"#a31515",fontWeight:700,margin:"0 0 6px"}}>{err("timing")}</p>}
        {(["now","later"] as const).map(v=><label key={v} style={{display:"flex",gap:12,alignItems:"center",padding:"12px 10px",fontSize:17,minHeight:48,cursor:"pointer"}}><input type="radio" name="timing" style={{width:22,height:22,flexShrink:0}} checked={form.timing===v} onChange={()=>set("timing",v)}/>{v==="now"?"Pay now · ابھی فیس دوں گا / گی":"Pay later: submit today with PKR 0 · بعد میں، آج کچھ نہیں دینا"}</label>)}
        {form.timing==="now"&&<div>          <PaymentInstructions settings={settings} status={settingsStatus} onRetry={refreshSettings} selectedMethod={form.paymentMethod} onSelectMethod={(method) => set("paymentMethod", method)} />
          <UploadBox title="Payment Slip / Receipt (can be added before approval)" value={form.paymentProofUrl} loading={Boolean(uploading.paymentProofUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("paymentProofUrl")}/></div>}</fieldset>}
        <Consent guardian={relative} error={err("candidateConsent")} checked={form.candidateConsent} onChange={(v) => set("candidateConsent", v)}/>
        <div style={{border:`2px solid ${truth?"#16a34a":GOLD}`,borderRadius:10,padding:14,margin:"12px 0",background:truth?"#f0fdf4":"#fffbeb"}}>
          <strong style={{color:GREEN,fontSize:16}}>Declaration · اقرار نامہ {truth?"✓ accepted":"(required)"}</strong>
          {truth?<p style={{...muted,margin:"6px 0 0"}}>Accepted by {signer.name} ({signer.relation}). <button type="button" style={linkButton} onClick={()=>{sign(false);setAffidavitOpen(true)}}>Read again</button></p>
            :<div><p style={{...muted,margin:"6px 0 10px"}}>Please read the declaration: your information is true, the Anjuman only connects families, and the rest is your own responsibility.</p><button type="button" style={affidavitButton} onClick={()=>setAffidavitOpen(true)}>Read declaration · اقرار نامہ پڑھیں</button></div>}
        </div>
        {affidavitOpen&&<AffidavitDialog guardian={relative} signer={signer} onSigner={setSigner} defaultName={form.name} onCancel={()=>{submitAfterSigning.current=false;setAffidavitOpen(false)}} onSign={by=>{sign(true);setAffidavitOpen(false);if(submitAfterSigning.current){submitAfterSigning.current=false;continueSubmit(form,true,by)}}}/>}
        {shareOpen&&<SharingDialog onClose={()=>setShareOpen(false)} onAnswer={yes=>{const next=applySharing(form,yes);setForm(next);setShareOpen(false);continueSubmit(next,truth,signer)}}/>}
        {form.shareChoice&&<div style={{border:"1px solid #b9cfc1",borderRadius:10,padding:14,margin:"12px 0",fontSize:16,lineHeight:1.6}}><strong style={{color:GREEN}}>Short introduction in WhatsApp groups:</strong> {form.shareChoice==="yes"?"Yes, you allowed it · اجازت دی":"No, private · اجازت نہیں دی"} <button type="button" style={linkButton} onClick={()=>setForm(old=>({...old,shareChoice:undefined,shareGroup:false,shareInstitution:false,shareAgeRange:false,sharePreferences:false}))}>Change answer</button></div>}
        <div data-field="obligation">{err("obligation")&&<p role="alert" style={{color:"#a31515",fontWeight:700,margin:"0 0 6px"}}>{err("obligation")}</p>}<Toggle label={free?"This service is free for my case. If the fee changes later, the Anjuman will ask me first. · میرے کیس کی کوئی فیس نہیں۔ فیس بدلی تو پہلے مجھ سے پوچھا جائے گا۔":"I agree to this fee. I will pay it before my case is closed. · مجھے یہ فیس منظور ہے۔ کیس مکمل ہونے سے پہلے ادا کروں گا / گی۔"} checked={obligation} onChange={acceptFee}/></div>
        <p style={{fontSize: 16,lineHeight:1.6,color:GREEN}}>After you submit, you can download a PDF copy of your form.</p>
        <div style={{ background: "#eef6ff", border: "1px solid #cfe4fb", color: "#315f7d", borderRadius: 9, padding: 12, fontSize: 16, lineHeight: 1.7, marginTop: 18 }}><ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 5 }}/>Match scores only help you choose. They do not promise a good match. Please meet the family and check for yourself.</div>
        {issues.length>0&&<section id="form-issues" role="alert" style={{border:"2px solid #dc2626",background:"#fff5f4",borderRadius:11,padding:16,marginTop:18}}>
          <strong style={{fontSize:19,color:"#8f1d12"}}>Not submitted yet. Please complete {issues.length===1?"this":`these ${issues.length} things`}:</strong>
          <p lang="ur" dir="rtl" style={{fontSize:18,margin:"4px 0"}}>فارم ابھی جمع نہیں ہوا۔ پہلے یہ مکمل کریں:</p>
          <ul style={{listStyle:"none",padding:0,margin:"8px 0 0",display:"grid",gap:10}}>{issues.map(i=><li key={i.key} style={{background:"white",border:"1px solid #efc4bd",borderRadius:9,padding:12,display:"flex",gap:10,justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"}}><span style={{flex:"1 1 200px",fontSize:16,lineHeight:1.55,color:"#2b1a17"}}>{i.text}<span lang="ur" dir="rtl" style={{display:"block",fontSize:18,lineHeight:1.8}}>{i.ur}</span></span><button type="button" style={primaryButton} onClick={()=>showIssue(i)}>Go there · درست کریں</button></li>)}</ul>
        </section>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22, flexWrap: "wrap" }}><Link to="/matrimonial" style={secondaryLink}>Cancel</Link><button type="submit" disabled={saving || Object.values(uploading).some(Boolean)} style={{ ...primaryButton, opacity: saving ? .6 : 1 }}>{saving ? <><Loader2 size={14} className="spin"/> Saving...</> : <><Heart size={14}/> {Object.values(uploading).some(Boolean)?"Please wait, a file is uploading…":"Submit form · فارم جمع کریں"}</>}</button></div>
        </div>
        {page<6&&issues.length>0&&<p role="status" style={{fontSize:16,color:"#8f1d12",fontWeight:700,margin:"16px 0 0"}}>{issues.length} {issues.length===1?"thing is":"things are"} still missing. <button type="button" style={linkButton} onClick={()=>go(6)}>Back to submit</button></p>}
        <div className="mat-nextbar" style={{display:"flex",gap:12,marginTop:18}}>
        {page>1&&<button type="button" style={primaryButton} onClick={()=>go(page-1)}>Previous · واپس</button>}
        {page<6&&<button type="button" style={primaryButton} onClick={()=>go(page+1)} className="mat-next">Next · آگے</button>}
        {loadedForm.current===form&&!draftInFlight&&!draftError&&<Link style={secondaryLink} to="/matrimonial">Exit · محفوظ</Link>}
        </div>
      </form>
    </section>
    <Responsive/>
  </div>;
}

function Section({ n, title: text, subtitle }: { n: string; title: string; subtitle: string }) { return <div style={{ borderBottom: "1px solid #eee", paddingBottom: 9, margin: "27px 0 15px" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ width: 30, height: 30, flexShrink: 0, display: "grid", placeItems: "center", background: GREEN, color: "white", borderRadius: "50%", fontSize: 16, fontWeight: 900 }}>{n}</span><h3 style={{ margin: 0, color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 18 }}>{text}</h3></div><p style={{ margin: "5px 0 0 33px", color: "#3d4c44", fontSize: 16, lineHeight: 1.55 }}>{subtitle}</p></div>; }
function Field({ label, error, why, k, children }: { label: string; error?: string; why?: string; k?: string; children: React.ReactNode }) { return <div data-field={k} data-error={error ? "true" : undefined} style={{minWidth:0}}><label style={labelStyle}>{label}</label>{why&&<p lang="ur" dir="rtl" style={{margin:"0 0 7px",fontSize:17,lineHeight:1.8,color:"#3d4c44"}}>{why}</p>}{children}{error && <div style={{ color: "#b91c1c", fontSize: 16, marginTop: 4 }}>{error}</div>}</div>; }
function Consent({ checked, onChange, error, guardian }: { guardian?: boolean; checked: boolean; onChange: (v:boolean)=>void; error?: string }) { return <div data-field="candidateConsent" data-error={error ? "true" : undefined} style={{ border: `1px solid ${error ? "#ef4444" : "#b9cfc1"}`, background: "#f7fbf8", borderRadius: 9, padding: 12, marginTop: 8 }}><label style={{ display: "flex", gap: 9, alignItems: "flex-start", cursor: "pointer", color: "#3d4c44", fontSize: 16, lineHeight: 1.6 }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width:22,height:22,flexShrink:0,marginTop: 3 }}/><span><strong style={{ color: GREEN }}>{guardian?"The candidate agrees · امیدوار راضی ہے *":"Candidate consent *"}</strong><br/>{guardian?"I asked the candidate and the candidate agrees to this form. The candidate is 18 or older. I take responsibility for this statement.":"I am the candidate and I am 18 or older. I agree to make this file, and I agree that the office may check my information. No one else can tick this for me."}<br/><span lang="ur" dir="rtl" style={{display:"block",marginTop:3,fontSize:18,lineHeight:1.9,color:"#2f3d35"}}>{guardian?"میں نے امیدوار سے پوچھ لیا ہے اور وہ اس فارم پر راضی ہے۔ امیدوار کی عمر ۱۸ سال یا زیادہ ہے۔ اس بیان کی ذمہ داری میری ہے۔":"صرف بالغ امیدوار اپنی آزادانہ رضامندی دے سکتا ہے۔ خاندان کا کوئی فرد اس کی جگہ رضامندی نہیں دے سکتا۔"}</span></span></label>{error && <div style={{ color: "#b91c1c", fontSize: 16, marginTop: 5 }}>{error}</div>}</div>; }
function Importance({ value, onChange }: { value: string; onChange: (v:string)=>void }) { return <Field label="Importance"><select style={input} value={value} onChange={(e) => onChange(e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>; }
function RangePreference({ title, min, max, importance, onMin, onMax, onImportance, error, k }: any) { return <div data-field={k} style={{ border: "1px solid #ece7de", borderRadius: 10, padding: 12 }}><strong style={{ color: GREEN, fontSize: 16 }}>{title}</strong><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}><input placeholder="Min" inputMode="numeric" style={input} value={min} onChange={(e) => onMin(e.target.value.replace(/[^0-9]/g,""))}/><input placeholder="Max" inputMode="numeric" style={inputError(error)} value={max} onChange={(e) => onMax(e.target.value.replace(/[^0-9]/g,""))}/></div><select style={{ ...input, marginTop: 8 }} value={importance} onChange={(e) => onImportance(e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select>{error && <div style={{ color: "#b91c1c", fontSize: 16, marginTop: 4 }}>{error}</div>}</div>; }
function PreferenceLayer({ title: text, value, onChange, hint, cities }: { cities?: readonly string[]; title: string; value: Layer; onChange: (k:keyof Layer,v:string)=>void; hint?: string }) { return <div style={{ border: "1px solid #ece7de", borderRadius: 10, padding: 13, marginBottom: 10 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}><strong style={{ color: GREEN, fontSize: 16 }}>{text}</strong><select aria-label={`${text}: how important`} style={{ ...input, width: 180 }} value={value.importance} onChange={(e) => onChange("importance", e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></div>{hint && <div style={{ color: "#3d4c44", fontSize: 16, margin: "5px 0" }}>{hint}</div>}<div className="pref-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12, marginTop: 8 }}>{([["primary","Primary · پہلی پسند","First choice · پہلی پسند"],["secondary","Secondary · دوسری پسند","Second choice · دوسری پسند"],["acceptable","Acceptable · یہ بھی ٹھیک ہے","Also acceptable · یہ بھی ٹھیک ہے"]] as const).map(([k,placeholder,name])=><div key={k} style={{minWidth:0}}><div style={{fontSize:16,fontWeight:700,color:"#2f3d35",margin:"4px 0"}}>{name}</div>{cities?<SearchPicker multi label={`${text}: ${name}`} value={value[k]} options={cities} onChange={v=>onChange(k,v)}/>:<input style={input} placeholder={placeholder} value={value[k]} onChange={e=>onChange(k,e.target.value)}/>}</div>)}</div></div>; }
function Toggle({ label, checked, onChange }: { label:string; checked:boolean; onChange:(v:boolean)=>void }) { return <label style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #e4e9e5", borderRadius: 8, padding: 13, color: "#26352d", fontSize: 16, lineHeight: 1.6, cursor: "pointer" }}><input type="checkbox" style={{width:22,height:22,flexShrink:0}} checked={checked} onChange={(e) => onChange(e.target.checked)}/>{label}</label>; }
function UploadBox({ title: text, value, loading, accept, onChange, error, k, camera, image = false }: any) { return <div data-field={k} data-error={error ? "true" : undefined}><label style={labelStyle}>{text}</label><label style={{ minHeight: 112, border: `2px dashed ${error ? "#ef4444" : value ? GOLD : "#ccd8cf"}`, borderRadius: 9, display: "grid", placeItems: "center", cursor: "pointer", background: value ? "#fff9ef" : "#fafbf9", padding: 9, textAlign: "center" }}>{loading ? <Loader2 className="spin"/> : value ? (image ? <SecureMatrimonialImage src={value} alt="Private candidate preview" style={{ maxHeight: 95, maxWidth: "100%", objectFit: "contain" }}/> : <div style={{ color: GREEN, fontWeight: 800 }}><FileCheck2 size={20}/><div style={{ fontSize: 16 }}>File uploaded · click to replace</div></div>) : <div style={{ color: "#3d4c44", fontSize: 16 }}><Upload size={20}/><div>Click to upload</div></div>}<input type="file" accept={accept} style={{ display: "none" }} onChange={onChange}/></label>{camera&&<label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8, minHeight: 46, border: `1px solid ${GREEN}`, borderRadius: 9, color: GREEN, fontWeight: 700, fontSize: 16, cursor: "pointer" }} className="mat-camera"><Camera size={19}/>Take photo · تصویر لیں<input type="file" accept="image/*" capture={camera} style={{ display: "none" }} onChange={onChange}/></label>}{error && <div style={{ color: "#b91c1c", fontSize: 16, marginTop: 4 }}>{error}</div>}</div>; }
function Responsive() { return <style>{`@keyframes spin{to{transform:rotate(360deg)}} .spin{animation:spin .9s linear infinite}.mat-registration-form fieldset{min-width:0}.mat-registration-form [hidden]{display:none!important}.mat-registration-form button:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}.mat-progress{margin-bottom:18px}.mat-steps{display:flex;gap:6px}.mat-steps button{flex:1;min-width:0;border:0;background:transparent;padding:10px 0;min-height:44px;cursor:pointer;color:#2f3d35;font-size:15px;line-height:1.4;text-align:start}.mat-steps i{display:block;height:8px;border-radius:9px;background:#d3dfd7;margin-bottom:7px}.mat-steps i[data-done]{background:#7fb596}.mat-steps button[aria-current] i{background:#1a4d2e}.mat-steps button[aria-current]{font-weight:700;color:#1a4d2e}.mat-step-now{display:none}.mat-next{margin-inline-start:auto}@media(hover:hover) and (pointer:fine){.mat-camera{display:none!important}}@media(max-width:760px){.mat-steps button span{display:none}.mat-step-now{display:block}.mat-nextbar{position:fixed;left:0;right:0;bottom:0;z-index:900;margin:0!important;padding:8px 14px calc(8px + env(safe-area-inset-bottom));background:white;border-top:1px solid #c9d8ce;box-shadow:0 -4px 16px rgba(0,0,0,.08)}.mat-nextbar button{flex:1;justify-content:center;min-height:48px}.mat-registration-form{padding:16px!important}.grid2,.pref-grid,.timeline-grid,.readiness-grid,.payment-account-grid{grid-template-columns:1fr!important}.grid2>[style*="span 2"]{grid-column:span 1!important}input,select,textarea{font-size:16px!important}}`}</style>; }
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #8fa698", borderRadius: 9, padding: "12px 13px", background: "white", color: "#26352d", fontSize: 17, minHeight:44 };
const inputError = (error?: string): React.CSSProperties => error ? { ...input, borderColor: "#ef4444", boxShadow: "0 0 0 2px rgba(239,68,68,.08)" } : input;
const labelStyle: React.CSSProperties = { display: "block", color: GREEN, fontSize: 16, fontWeight: 800, marginBottom: 7, lineHeight: 1.4 };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 };
const card: React.CSSProperties = { background: "white", border: "1px solid #e9e3da", borderRadius: 15, padding: 26, boxShadow: "0 6px 28px rgba(0,0,0,.055)" };
const title: React.CSSProperties = { color: GREEN, fontFamily: "'Playfair Display', serif", margin: "12px 0 8px" };
const muted: React.CSSProperties = { color: "#3d4c44", fontSize: 16, lineHeight: 1.7 };
const primaryButton: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 15px", textDecoration: "none", fontSize: 16, fontWeight: 800, minHeight:44, cursor: "pointer" };
const secondaryLink: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: "white", color: GREEN, border: "1px solid #d5ded8", borderRadius: 8, padding: "9px 14px", textDecoration: "none", fontSize: 16, fontWeight: 800 };
const detailsBox: React.CSSProperties = { border: "1px solid #e8e3da", borderRadius: 10, padding: "0 13px", marginBottom: 12 };
const summaryStyle: React.CSSProperties = { padding: "14px 0", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, color: GREEN, fontWeight: 800, fontSize: 16 };
const errorBox: React.CSSProperties = { background: "#fee2e2", color: "#b91c1c", border: "1px solid #fecaca", borderRadius: 9, padding: 14, marginBottom: 14, lineHeight: 1.6, fontSize: 16 };

// AEA-MAT-03: the affidavit (حلفیہ بیان) is read in full and signed in a dialog before submission.
function AffidavitDialog({ guardian, signer, onSigner, defaultName, onCancel, onSign }: { guardian: boolean; signer: { name: string; relation: string; read: boolean }; onSigner: (s: { name: string; relation: string; read: boolean }) => void; defaultName: string; onCancel: () => void; onSign: (signer: { name: string; relation: string; read: boolean }) => void }) {
  const name = signer.name || (signer.relation === "Self" ? defaultName : "");
  const ready = signer.read && name.trim().length >= 3;
  return <FormDialog title="اقرار نامہ · Declaration" onClose={onCancel}>
      <p style={{ ...muted, marginTop: 0 }}>Anjuman-e-Araian Faisalabad · Matrimonial service · version {AFFIDAVIT_VERSION}</p>
      <div dir="rtl" lang="ur" style={{ fontFamily: '"Noto Nastaliq Urdu","Noto Naskh Arabic","Jameel Noori Nastaleeq",serif', fontSize: 19, lineHeight: 2.1, background: "#faf7f2", border: "1px solid #e9dfc9", borderRadius: 10, padding: "12px 16px" }}>
        <p style={{ margin: "0 0 6px" }}>میں <b>{name || "________"}</b> ({signer.relation === "Self" ? "امیدوار خود" : signer.relation})، {AFFIDAVIT_UR[0].replace(/^میں /, "")}</p>
        <ol style={{ margin: 0, paddingInlineStart: 30, listStyle: "decimal" }}>{AFFIDAVIT_UR.slice(1).map((line, i) => <li key={i}>{line}</li>)}</ol>
      </div>
      <details style={{ marginTop: 10 }}><summary style={{ cursor: "pointer", color: GREEN, fontWeight: 700, fontSize: 16 }}>English translation</summary>
        <p style={{ fontSize: 16, lineHeight: 1.7, margin: "8px 0 4px" }}>{AFFIDAVIT_EN[0]}</p>
        <ol style={{ fontSize: 16, lineHeight: 1.7, margin: 0, paddingInlineStart: 26, listStyle: "decimal" }}>{AFFIDAVIT_EN.slice(1).map((line, i) => <li key={i}>{line}</li>)}</ol>
      </details>
      <div className="grid2" style={{ ...grid2, marginTop: 14 }}>
        <Field label="Who is filling this form? · فارم کون بھر رہا ہے؟"><select style={input} value={signer.relation} onChange={e => onSigner({ ...signer, relation: e.target.value })}>{AFFIDAVIT_RELATIONS.filter(r => guardian ? r !== "Self" : r === "Self").map(r => <option key={r} value={r}>{r === "Self" ? "Candidate (self) · امیدوار خود" : r}</option>)}</select></Field>
        <Field label="Your full name · آپ کا پورا نام"><input style={input} value={name} onChange={e => onSigner({ ...signer, name: e.target.value })}/></Field>
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 14, fontSize: 16, lineHeight: 1.6, cursor: "pointer" }}>
        <input type="checkbox" style={{ width: 22, height: 22, marginTop: 3, flexShrink: 0 }} checked={signer.read} onChange={e => onSigner({ ...signer, name, read: e.target.checked })}/>
        <span>میں نے یہ اقرار نامہ پڑھ اور سمجھ لیا ہے اور اسے منظور کرتا / کرتی ہوں۔ · I have read and understood this declaration, and I accept it.</span>
      </label>
      <p style={{ ...muted, fontSize: 16 }}>No signature on paper is needed. Your name, the date and the time are saved with the form. · کاغذ پر دستخط کی ضرورت نہیں۔ آپ کا نام، تاریخ اور وقت فارم کے ساتھ محفوظ ہوں گے۔</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
        <button type="button" style={secondaryLink} onClick={onCancel}>Cancel</button>
        <button type="button" disabled={!ready} style={{ ...affidavitButton, opacity: ready ? 1 : .5 }} onClick={() => { const by = { ...signer, name: name.trim() }; onSigner(by); onSign(by); }}>I accept · مجھے منظور ہے</button>
      </div>
  </FormDialog>;
}
const subHead: React.CSSProperties = { color: GREEN, fontSize: 18, margin: "22px 0 10px", fontWeight: 800 };
const affidavitButton: React.CSSProperties = { background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "12px 18px", minHeight: 48, fontWeight: 800, fontSize: 16, cursor: "pointer" };
const linkButton: React.CSSProperties = { background: "none", border: 0, color: GREEN, textDecoration: "underline", cursor: "pointer", fontSize: "inherit", padding: 0 };
