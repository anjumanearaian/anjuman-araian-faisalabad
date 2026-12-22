import {unresolvedOther} from "../components/ui/OtherChoice";
import {OtherChoice, HeightFeetInches} from "../components/ui/OtherChoice";
import {ProtectedSummaryActions} from "../components/admin/ProtectedSummaryActions";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, CheckCircle, ChevronDown, FileCheck2, Heart, Loader2, LockKeyhole, Save, ShieldCheck, Upload } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { BehaviorQuestionnaire, ReadinessPanel, TimelineField } from "../components/matrimonial/MatrimonialSmartFields";
import { apiClient } from "../lib/apiClient";
import { uploadFile } from "../lib/upload";
import { AFFIDAVIT_VERSION, AFFIDAVIT_RELATIONS, AFFIDAVIT_UR, AFFIDAVIT_EN } from "../lib/matrimonialAffidavit";
import { CompatibilityScience, type ValueAnswers, type ScaleAnswers } from "../components/matrimonial/CompatibilityScience";
import { createMatrimonial, fetchMyMatrimonialProfiles, MatrimonialProfile } from "../lib/matrimonialStore";
import { useSiteSettings } from "../lib/useSiteSettings";
import { PaymentInstructions } from "../components/PaymentInstructions";
import { LegalAssistanceRequest } from "../components/matrimonial/LegalAssistanceRequest";
import { citiesForProvince, pakistanCitiesByProvince } from "../lib/pakistanLocations";
import {
  CONTACT_PRIVACY_OPTIONS, EDUCATION_OPTIONS, EMPLOYMENT_TYPE_OPTIONS, FAMILY_SETUP_OPTIONS, IMPORTANCE_OPTIONS, INCOME_BANDS,
  MARITAL_STATUS_OPTIONS, PHOTO_PRIVACY_OPTIONS, PROFESSION_OPTIONS, RESIDENCE_STATUS_OPTIONS, SECT_OPTIONS,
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

type Layer = { primary: string; secondary: string; acceptable: string; importance: string };
// AEA-MAT-03: standard Pakistani rishta biodata family details (stored privately in profileData.family).
type FamilyDetails = { fatherName: string; fatherOccupation: string; motherOccupation: string; brothers: string; brothersMarried: string; sisters: string; sistersMarried: string; houseStatus: string; biradari: string; motherTongue: string; aboutMe: string; aboutFamily: string };
const blankFamily = (): FamilyDetails => ({ fatherName: "", fatherOccupation: "", motherOccupation: "", brothers: "", brothersMarried: "", sisters: "", sistersMarried: "", houseStatus: "", biradari: "Arain", motherTongue: "Punjabi", aboutMe: "", aboutFamily: "" });
const HOUSE_OPTIONS = ["", "Own house", "Rented", "Family / joint house", "Apartment (own)", "Prefer not to say"];
const TONGUE_OPTIONS = ["Punjabi", "Urdu", "Saraiki", "Pashto", "Sindhi", "English", "Other"];
type FormState = {
  profileId: string;
  shareGroup?:boolean;shareInstitution?:boolean;sharePreferences?:boolean;shareAgeRange?:boolean;page?:number; timing?:"now"|"later"; personality?:string; familyValues?:string; region?:string;
  legalAssistanceRequested?: boolean;
  family: FamilyDetails; cnicFrontUrl: string; cnicBackUrl: string;
  values: ValueAnswers; emotional: ScaleAnswers; personalityItems: ScaleAnswers;
  legalAssistanceExisting?: boolean;
  name: string; relationToCandidate: string; candidateConsent: boolean; gender: "male" | "female"; age: string; dateOfBirth: string; heightCm: string;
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
  profileId: "", name: "", relationToCandidate: "Self", candidateConsent: false, gender: "male", age: "", dateOfBirth: "", heightCm: "",
  maritalStatus: "Never Married", country: "Pakistan", province: "Punjab", city: "Faisalabad", nationality: "Pakistani", residenceStatus: "Pakistan Resident",
  education: "", profession: "", employmentType: "", employerType: "", incomeBand: "Prefer not to say", currency: "PKR",
  contact: "", familySetup: "", sect: "Prefer not to specify", languages: "", hobbies: "", familyNotes: "", relocation: "",
  timelineValue:"", timelineUnit:"months", timelineFlexibility:"flexible", behaviorAnswers:blankBehaviorAnswers(),
  photoUrl: "", additionalPhotos: [], paymentProofUrl: "", paymentMethod: "",
  ageMin: "", ageMax: "", ageImportance: "must", heightMin: "", heightMax: "", heightImportance: "nice to have",
  educationPref: blankLayer(), professionPref: blankLayer(), countryPref: blankLayer(), cityPref: blankLayer(), maritalPref: blankLayer(), residencePref: blankLayer(), familyPref: blankLayer(), sectPref: blankLayer(), relocationPref: blankLayer(),
  incomeMinimum: "", incomeImportance: "preferred", partnerNotes: "",
  photoVisibility: "admin_only", contactVisibility: "admin_only", broadLocation: false, showHeight: false,
  family: blankFamily(), cnicFrontUrl: "", cnicBackUrl: "",
  values: {}, emotional: {}, personalityItems: {},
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
    ...blank(),shareGroup:p.privacyData?.shareGroup===true,shareInstitution:p.privacyData?.shareInstitution===true,sharePreferences:p.privacyData?.sharePreferences===true,shareAgeRange:p.privacyData?.shareAgeRange===true,personality:profile.personality||"",familyValues:profile.familyValues||"",region:profile.region||"", legalAssistanceExisting: profile.legalAssistanceRequested === true, profileId: p.id, name: p.name || "", relationToCandidate: p.relationToCandidate || "Self", candidateConsent: Boolean(p.candidateConsent), gender: (p.gender as any) || "male", age: p.age || "", dateOfBirth: p.dateOfBirth || "", heightCm: p.heightCm ? String(p.heightCm) : "",
    maritalStatus: p.maritalStatus || profile.maritalStatus || "Never Married", country: p.country || "Pakistan", province: p.province || "", city: p.city || "", nationality: p.nationality || profile.nationality || "", residenceStatus: p.residenceStatus || profile.residenceStatus || "",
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
  const [quote,setQuote]=useState<{fee:number;paid:number;due:number;basis?:string;freeUntil?:string|null}|null>(null);
  const free=quote?.fee===0;
  const [truth,sign]=useState(false),[obligation,acceptFee]=useState(false);
  const [affidavitOpen,setAffidavitOpen]=useState(false),[signer,setSigner]=useState<{name:string;relation:string;read:boolean}>({name:"",relation:"Self",read:false});
  const setFamily=(k:keyof FamilyDetails,v:string)=>setForm(old=>({...old,family:{...old.family,[k]:v}}));
  const page=Number.isInteger(form.page)&&form.page!>=1&&form.page!<=6?form.page!:1;
  const go=(n:number)=>{setForm(old=>({...old,page:n}));window.scrollTo({top:160,behavior:"smooth"});};
  useEffect(()=>{sign(false);acceptFee(false)},[form,quote]);
  useEffect(()=>{
    if(!authenticated)return;
    let cancelled=false;
    setQuote(null);
    apiClient<{fee:number;paid:number;due:number;basis?:string;freeUntil?:string|null}>("/matrimonial/service-quote"+(requestedId?"?id="+encodeURIComponent(requestedId):""))
      .then(q=>{if(!cancelled)setQuote(q)}).catch(()=>{if(!cancelled)setQuote(null)});
    return ()=>{cancelled=true};
  },[authenticated,requestedId]);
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

  const [handoffCode,codeChange]=useState(""),[handoffEmail,emailChange]=useState(""),[handMessage,messageChange]=useState(""),[handBusy,busyChange]=useState(false);
  const [authorized,authorize]=useState(false);
  const relative=form.relationToCandidate!=="Self";
  async function transfer(action:"offer"|"accept"|"revoke"){
    if(handBusy||draftInFlight||draftError||saving)return;
    if(action==="accept"&&!window.confirm("Replace the current new draft with family suggestions? Review all fields and provide your own consent."))return;
    busyChange(true);
    try{
      const result=await apiClient<{code?:string;fields?:Partial<FormState>}>("/matrimonial/family-draft",{method:"POST",body:JSON.stringify(action==="offer"?{action,email:handoffEmail,authorized}:{action,code:handoffCode.trim()})});
      codeChange(result.code||"");
      if(result.fields)setForm({...blank(),...result.fields,relationToCandidate:"Self",candidateConsent:false,page:1});
      messageChange(action==="offer"?"Copy the code and give it privately to the candidate. It expires in 24 hours or when you edit this draft.":action==="accept"?"Review each section. Add your own contact, documents and consent.":"Code revoked.");
    }catch(e:any){messageChange(e.message||"Unable to transfer draft.")}
    finally{busyChange(false)}
  }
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
        if (cancelled) return;
        if(draft&&typeof draft.updatedAt!=="string")throw new Error("Draft revision unavailable. Reload before editing.");
        draftRevision.current=draft?.updatedAt??null;
        const draftData = draft?.data && draft.status !== "submitted" ? draft.data : null;
        if (draftData?.profileId && draftData.profileId !== requestedId) throw new Error("Saved draft does not belong to the requested candidate. Contact the office before editing.");
        const restored: FormState = draftData ? { ...next, ...draftData, behaviorAnswers:{...next.behaviorAnswers,...(draftData.behaviorAnswers||{})}, profileId: requestedId } : next;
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
        .catch((e:any)=>{draftFailed.current=true;setDraftError(e?.status===409?"Draft changed in another session. Reload before editing or submitting.":"Draft save could not be confirmed. Retry safely before submitting.");setSaveState("Draft save paused");})
        .finally(()=>{draftBusy.current=false;setDraftInFlight(false);});
    }, 800);
    return () => window.clearTimeout(timer);
  }, [form, authenticated, initializing, saving, submitted, completion, requestedId, draftInFlight,draftRetry]);

  const set = (key: keyof FormState, value: any) => { setForm((old) => ({ ...old, [key]: value })); setErrors((old) => ({ ...old, [key]: "" })); };
  const setLayer = (key: keyof Pick<FormState, "educationPref" | "professionPref" | "countryPref" | "cityPref" | "maritalPref" | "residencePref" | "familyPref" | "sectPref" | "relocationPref">, child: keyof Layer, value: string) => setForm((old) => ({ ...old, [key]: { ...(old[key] as Layer), [child]: value } }));
  const setBehavior = (key:BehaviorKey,value:number|undefined) => setForm((old) => ({...old,behaviorAnswers:{...old.behaviorAnswers,[key]:value}}));
  const changeProvince = (province: string) => { const cities = citiesForProvince(province); setForm((old) => ({ ...old, province, city: cities.includes(old.city) ? old.city : (cities[0] || "") })); };

  const upload = (key: "photoUrl" | "paymentProofUrl" | "cnicFrontUrl" | "cnicBackUrl") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const max = file.type.startsWith("image/") ? 12 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > max) { setErrors((old) => ({ ...old, [key]: "File is too large." })); return; }
    setUploading((old) => ({ ...old, [key]: true }));
    try { set(key, await uploadFile(file, key === "photoUrl" ? "matrimonial-photo" : key === "paymentProofUrl" ? "matrimonial-payment-proof" : "matrimonial-cnic")); }
    catch (e: any) { setErrors((old) => ({ ...old, [key]: e?.message || "Upload failed." })); }
    finally { setUploading((old) => ({ ...old, [key]: false })); e.target.value = ""; }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Candidate name is required.";
    if (!/^\d{2,3}$/.test(form.age.trim()) || Number(form.age) < 18 || Number(form.age) > 110) next.age = "Candidate must be an adult aged 18 or above.";
    if (!form.city.trim()) next.city = "City is required.";
    if (!form.education.trim()||unresolvedOther(form.education)) next.education = "Specify your education, including Other.";
    if (!form.profession.trim()||unresolvedOther(form.profession)) next.profession = "Specify your profession, including Other.";
    for(const key of ["country","employmentType","residenceStatus"] as const)if(unresolvedOther(form[key]))next[key]="Specify the selected Other value.";
    if (!form.contact.trim()) next.contact = "A private contact / WhatsApp number is required.";
    if (!form.photoUrl) next.photoUrl = "A candidate photograph is required for verification. It remains private under your photo setting.";
    if (!form.cnicFrontUrl) next.cnicFrontUrl = "Upload the front of the CNIC / B-Form. It is seen only by the authorised office.";
    if (!form.cnicBackUrl) next.cnicBackUrl = "Upload the back of the CNIC / B-Form.";
    if(form.relationToCandidate!=="Self") next.candidateConsent="Family registration is not yet authorized. Do not submit another person’s profile until their independent consent and delegation are verified.";
    else if (!form.candidateConsent) next.candidateConsent = "The adult candidate must personally confirm consent.";
    if (form.ageMin && form.ageMax && Number(form.ageMin) > Number(form.ageMax)) next.ageMax = "Maximum preferred age must be greater than minimum age.";
    if (form.heightMin && form.heightMax && Number(form.heightMin) > Number(form.heightMax)) next.heightMax = "Maximum preferred height must be greater than minimum height.";
    if((!free&&!form.timing)||!truth||!obligation||!quote)next.form=free?"Sign the affidavit and the declaration.":"Review your fee, select payment timing, sign the affidavit and the fee declaration.";
    if(Object.keys(next).length)go(next.name||next.age||next.contact?1:next.city||next.education||next.profession||next.country||next.employmentType||next.residenceStatus?2:next.ageMax||next.heightMax?4:next.photoUrl||next.cnicFrontUrl||next.cnicBackUrl?5:6);
    setErrors(next);
    if (Object.keys(next).length) window.setTimeout(() => document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
    return Object.keys(next).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!hydrated.current || initializing || saving || !validate()) return;
    if(draftBusy.current||draftFailed.current||submitting.current)return;
    submitting.current=true;
    setSaving(true); setErrors({});
    const timelineDays = normalizeTimelineDays(form.timelineValue,form.timelineUnit);
    const profileData = {
      declaration:{timing:free?"now":form.timing,fee:quote?.fee,truth,obligation,affidavit:{version:AFFIDAVIT_VERSION,signerName:signer.name.trim(),relation:signer.relation,accepted:true}},
      family:form.family,cnicFrontUrl:form.cnicFrontUrl,cnicBackUrl:form.cnicBackUrl,
      values:form.values,emotional:form.emotional,personalityItems:form.personalityItems,
      personality:form.personality,familyValues:form.familyValues,region:form.region,
      familySetup: form.familySetup, sect: form.sect, languages: splitValues(form.languages), hobbies: form.hobbies, familyNotes: form.familyNotes,
      relocation: form.relocation, employmentType: form.employmentType, employerType: form.employerType, incomeBand: form.incomeBand, nationality: form.nationality, residenceStatus: form.residenceStatus,
      marriageTimeline:timelineLabel(form.timelineValue,form.timelineUnit,form.timelineFlexibility), marriageTimelineValue:Number(form.timelineValue||0)||undefined, marriageTimelineUnit:form.timelineUnit, marriageTimelineDays:timelineDays||undefined, marriageTimelineFlexibility:form.timelineFlexibility,
      behavior:form.behaviorAnswers,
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
        privacyData: { shareGroup:!!form.shareGroup,shareInstitution:!!form.shareInstitution,sharePreferences:!!form.sharePreferences,shareAgeRange:!!form.shareAgeRange,profileVisibility: "matches_only", photoVisibility: form.photoVisibility, contactVisibility: form.contactVisibility, broadLocation: form.broadLocation, showHeight: form.showHeight },
        candidateConsent: form.candidateConsent, applicationSource: form.relationToCandidate === "Self" ? "self_service" : "guardian_service",
        photoUrl: form.photoUrl, additionalPhotos: form.additionalPhotos, paymentProofUrl: form.paymentProofUrl || undefined,
      });
      setSubmitted(saved);
      setSaveState("Submitted for review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) { setErrors({ form: e?.message || "The profile could not be submitted." }); window.scrollTo({ top: 250, behavior: "smooth" }); }
    finally { submitting.current=false;setSaving(false); }
  };

  if (!authenticated) return <div><PageHeader title="Matrimonial Candidate Profile" subtitle="Private verified registration" breadcrumb={["Home", "Matrimonial", "Profile"]}/><section style={{ maxWidth: 520, margin: "46px auto", padding: "0 20px" }}><div style={card}><LockKeyhole size={32} color={GOLD}/><h2 style={title}>Verify your account</h2><p style={muted}>Sign in with a verified email before entering private matrimonial information.</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/></div></section></div>;
  if (initializing) return <div><PageHeader title="Matrimonial Candidate Profile" breadcrumb={["Home", "Matrimonial", "Profile"]}/><div style={{ minHeight: 300, display: "grid", placeItems: "center", color: "#777" }}><Loader2 className="spin"/> Loading secure form...</div></div>;
  if (!hydrated.current) return <div><PageHeader title="Matrimonial Help Desk" breadcrumb={["Home", "Matrimonial"]}/><section style={{ maxWidth: 600, margin: "40px auto", padding: "0 20px" }}><div role="alert" style={errorBox}>{errors.form || "The secure draft could not be loaded. Your saved data has not been replaced."}</div><button type="button" style={primaryButton} onClick={() => window.location.reload()}>Retry / دوبارہ کوشش کریں</button></section></div>;
  if (submitted) return <div><PageHeader title="Profile Submitted" subtitle="Private matrimonial application" breadcrumb={["Home", "Matrimonial"]}/><section style={{ maxWidth: 680, margin: "52px auto", padding: "0 20px" }}><div style={{ ...card, textAlign: "center" }}><CheckCircle size={48} color={GREEN}/><h2 style={title}>Candidate profile received</h2><p style={muted}>Reference <strong>{submitted.profileCode}</strong>. Submission received; administrative approval, verification and payment review remain separate.</p><section style={{textAlign:"left",margin:"16px 0"}}><ProtectedSummaryActions autoPrepare endpoint={"/matrimonial/mine/"+encodeURIComponent(submitted.id)+"/submission-summary"}/></section><div style={{ display: "flex", gap: 9, justifyContent: "center", flexWrap: "wrap", marginTop: 18 }}><Link to="/matrimonial" style={secondaryLink}>Matrimonial Dashboard</Link><button onClick={() => window.print()} style={primaryButton}><Save size={14}/> Print / Save Record</button></div></div></section></div>;

  return <div className="aea-form-page">
    <PageHeader title={form.profileId ? "Edit Candidate Profile" : "Create Candidate Profile"} subtitle="Structured profile, layered preferences and privacy-first matching" breadcrumb={["Home", "Matrimonial", form.profileId ? "Edit Profile" : "New Profile"]}/>
    <section style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 20px 72px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}><Link to="/matrimonial" style={{ color: GREEN, textDecoration: "none", fontWeight: 800, fontSize: 15, display: "inline-flex", alignItems: "center", gap: 5 }}><ArrowLeft size={14}/> Dashboard</Link><span role="status" className="aea-save-status">{saveState}</span></div>
      {draftError&&<div role="alert" style={errorBox}>{draftError}<div><button type="button" style={primaryButton} onClick={()=>{draftFailed.current=false;setDraftError("");setDraftRetry(v=>v+1);}}>Retry save</button> <button type="button" style={primaryButton} onClick={()=>{if(window.confirm("Reload saved data? Unsaved changes on this screen may be lost."))window.location.reload()}}>Reload saved draft</button></div></div>}
      <button type="button" style={secondaryLink} onClick={async()=>{
        const url=location.origin+"/matrimonial/new";
        try{if(navigator.share)await navigator.share({title:"Matrimonial Help Desk",url});
        else {await navigator.clipboard.writeText(url);setSaveState("Blank form link copied")}}
        catch{setSaveState("Sharing cancelled or unavailable")}
      }}>Share blank registration link · خالی فارم شیئر کریں</button>
      <details style={{...detailsBox,background:"white",marginTop:12}}><summary style={summaryStyle}>Profile completeness · تفصیل</summary><ReadinessPanel readiness={readiness} title="Your Profile & Match Readiness"/></details>
      <div style={{ background: "#f0f7f3", border: "1px solid #d7e7dc", borderRadius: 11, padding: 13, marginBottom: 16, display: "flex", gap: 9 }}><ShieldCheck size={18} color={GREEN}/><div style={{ color: "#526159", fontSize: 15, lineHeight: 1.65 }}><strong>Privacy rule:</strong> candidate photographs, names and contacts are not public. The matching engine initially uses anonymized profile codes. Photo/contact release follows the privacy setting and mutual-consent workflow.</div></div>
      {errors.form && <div style={errorBox}>{errors.form}</div>}
      <form className="mat-registration-form" noValidate onSubmit={e=>{if(page===6&&!relative)void submit(e);else e.preventDefault()}} style={card}>
        <nav aria-label="Registration steps" style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:16}}>
          {["Profile · تعارف","Career · تعلیم","Family · خاندان","Preferences · ترجیحات","Privacy · رازداری","Review · اقرار"].map((name,i)=><button key={i} type="button" disabled={relative&&i>=4} aria-current={page===i+1?"step":undefined} style={{...primaryButton,minHeight:44,background:page===i+1?GREEN:"#ecf4ef",color:page===i+1?"white":GREEN}} onClick={()=>go(i+1)}>{i+1} {name}</button>)}
        </nav>
        {relative&&<p>Prepare steps 1–4. Return to step 1 to share a private code with the candidate. <button type="button" style={primaryButton} onClick={()=>go(1)}>Family code · کوڈ</button></p>}
        <p style={{color:GREEN,fontWeight:700,fontSize:14,margin:"8px 0"}}>Step {page} of 6 · مرحلہ {page} از 6</p><progress aria-label="Registration progress" style={{width:"100%",accentColor:GREEN,height:10}} value={page} max={6}/>
        <div hidden={page!==1}>
        <Section n="1" title="Candidate & Guardian" subtitle="Who is the profile for, and who is managing it?"/>
        <div className="grid2" style={grid2}>
        {!requestedId&&<details open={relative} style={detailsBox}>
          <summary style={summaryStyle}>Family draft · خاندان کی مدد سے فارم تیار کریں</summary>
          <p dir="rtl">رشتہ دار ابتدائی معلومات تیار کر کے کوڈ صرف امیدوار کو دیں۔ امیدوار اپنے تصدیق شدہ اکاؤنٹ میں کوڈ درج کرکے معلومات چیک کرے اور خود درخواست جمع کروائے۔</p>
          {relative&&<>
            <p>Only basic profile, family, interests and general preferences are copied. Keep private contact, photos, references and payment details with the candidate.</p>
            <Field label="Candidate's verified email"><input style={input} type="email" value={handoffEmail} onChange={e=>emailChange(e.target.value)}/></Field>
            <Toggle checked={authorized} onChange={authorize} label="The adult candidate authorized me to prepare these details. I confirm they are accurate."/>
            <button type="button" disabled={!authorized||handBusy||loadedForm.current!==form||!!draftError||!handoffEmail} style={primaryButton} onClick={()=>transfer("offer")}>Create private code</button>
          </>}
          <Field label="One-time code · نجی کوڈ"><input autoComplete="off" style={input} value={handoffCode} onChange={e=>codeChange(e.target.value)}/></Field>
          <button type="button" style={primaryButton} disabled={handBusy||!handoffCode||draftInFlight||!!draftError} onClick={()=>transfer(relative?"revoke":"accept")}>{relative?"Revoke code":"Import family draft"}</button>
          <p role="status">{handMessage}</p>
        </details>}
          <Field label="Profile managed for *"><select style={input} value={form.relationToCandidate} onChange={(e) => set("relationToCandidate", e.target.value)}>{RELATIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Candidate Full Name *" error={errors.name}><input autoComplete="name" style={inputError(errors.name)} value={form.name} onChange={(e) => set("name", e.target.value)}/></Field>
          <Field label="Gender *"><select style={input} value={form.gender} onChange={(e) => set("gender", e.target.value)}><option value="male">Male</option><option value="female">Female</option></select></Field>
          <Field label="Age *" error={errors.age}><input type="number" min={18} max={80} style={inputError(errors.age)} value={form.age} onChange={(e) => set("age", e.target.value)}/></Field>
          <Field label="Date of Birth (optional)"><input type="date" style={input} value={form.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)}/></Field>
          <Field label="Height · قد (ft / in)"><HeightFeetInches value={form.heightCm} onChange={v=>set("heightCm",v)}/></Field>
          <Field label="Private Contact / WhatsApp *" error={errors.contact}><input inputMode="tel" style={inputError(errors.contact)} value={form.contact} onChange={(e) => set("contact", e.target.value)}/></Field>
        </div>



        </div><div hidden={page!==2}>
        <Section n="2" title="Location, Education & Career" subtitle="For Pakistan-based and overseas candidates across education and professional backgrounds."/>
        <div className="grid2" style={grid2}>
          <Field label="Country" error={errors.country}><OtherChoice label="country" value={form.country} options={COMMON_COUNTRIES} onChange={v=>set("country",v)} maxLength={100}/></Field>
          {form.country === "Pakistan" ? <Field label="Province / Region"><select style={input} value={form.province} onChange={(e) => changeProvince(e.target.value)}>{PROVINCES.map((x) => <option key={x}>{x}</option>)}</select></Field> : <Field label="State / Province"><input style={input} value={form.province} onChange={(e) => set("province", e.target.value)}/></Field>}
          <Field label="City *" error={errors.city}>{form.country === "Pakistan" && pakistanCities.length ? <select style={inputError(errors.city)} value={form.city} onChange={(e) => set("city", e.target.value)}>{pakistanCities.map((x) => <option key={x}>{x}</option>)}</select> : <input style={inputError(errors.city)} value={form.city} onChange={(e) => set("city", e.target.value)}/>}</Field>
          <Field label="Nationality"><input style={input} value={form.nationality} onChange={(e) => set("nationality", e.target.value)}/></Field>
          <Field label="Residence / Visa Status" error={errors.residenceStatus}><OtherChoice label="residenceStatus" value={form.residenceStatus} options={RESIDENCE_STATUS_OPTIONS} onChange={v=>set("residenceStatus",v)} maxLength={120}/></Field>
          <Field label="Education *" error={errors.education}><OtherChoice label="education" value={form.education} options={EDUCATION_OPTIONS} onChange={v=>set("education",v)} maxLength={150}/></Field>
          <Field label="Profession / Sector *" error={errors.profession}><OtherChoice label="profession" value={form.profession} options={PROFESSION_OPTIONS} onChange={v=>set("profession",v)} maxLength={150}/></Field>
          <Field label="Employment Type" error={errors.employmentType}><OtherChoice label="employmentType" value={form.employmentType} options={EMPLOYMENT_TYPE_OPTIONS} onChange={v=>set("employmentType",v)} maxLength={120}/></Field>
          <Field label="Employer / Organization Type"><input placeholder="Government department, private company, own business, university..." style={input} value={form.employerType} onChange={(e) => set("employerType", e.target.value)}/></Field>
          <Field label="Income Band"><select style={input} value={form.incomeBand} onChange={(e) => set("incomeBand", e.target.value)}>{INCOME_BANDS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Currency"><select style={input} value={form.currency} onChange={(e) => set("currency", e.target.value)}>{["PKR","AED","SAR","QAR","OMR","BHD","KWD","GBP","USD","CAD","AUD","EUR"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        </div>

        </div><div hidden={page!==3}>
        <Section n="3" title="Family, Lifestyle & Marriage Intentions" subtitle="Short structured details improve compatibility without making the form unnecessarily complicated."/>
        <div className="grid2" style={grid2}>
          <Field label="Family Setup"><select style={input} value={form.familySetup} onChange={(e) => set("familySetup", e.target.value)}><option value="">Select</option>{FAMILY_SETUP_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Sect (optional)"><select style={input} value={form.sect} onChange={(e) => set("sect", e.target.value)}>{SECT_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Languages"><input placeholder="Urdu, Punjabi, English" style={input} value={form.languages} onChange={(e) => set("languages", e.target.value)}/></Field>
          <Field label="Relocation Preference"><input placeholder="Open to Lahore / Pakistan / Gulf / overseas..." style={input} value={form.relocation} onChange={(e) => set("relocation", e.target.value)}/></Field>
          <TimelineField value={form.timelineValue} unit={form.timelineUnit} flexibility={form.timelineFlexibility} onValue={v=>set("timelineValue",v)} onUnit={v=>set("timelineUnit",v)} onFlexibility={v=>set("timelineFlexibility",v)}/>
          <Field label="Hobbies / Interests"><input placeholder="Reading, sports, travel..." style={input} value={form.hobbies} onChange={(e) => set("hobbies", e.target.value)}/></Field>
          <div style={{ gridColumn: "span 2" }}><Field label="Family Notes"><textarea rows={3} style={{ ...input, resize: "vertical" }} value={form.familyNotes} onChange={(e) => set("familyNotes", e.target.value)}/></Field></div>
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
        <Section n="4" title="Partner Preferences" subtitle="Use Primary → Secondary → Acceptable choices. This creates explainable two-way compatibility percentages."/>
        <Field label="Preferred region · مطلوبہ علاقہ"><select style={input} value={form.region||""} onChange={e=>set("region",e.target.value)}>{["","All Pakistan","All Punjab","Selected cities","Overseas","No preference"].map(v=><option key={v} value={v}>{v||"Select"}</option>)}</select></Field>
        <div className="grid2" style={grid2}>
          <RangePreference title="Preferred Age" min={form.ageMin} max={form.ageMax} importance={form.ageImportance} onMin={(v:string) => set("ageMin", v)} onMax={(v:string) => set("ageMax", v)} onImportance={(v:string) => set("ageImportance", v)} error={errors.ageMax}/>
          <RangePreference title="Preferred Height (cm)" min={form.heightMin} max={form.heightMax} importance={form.heightImportance} onMin={(v:string) => set("heightMin", v)} onMax={(v:string) => set("heightMax", v)} onImportance={(v:string) => set("heightImportance", v)} error={errors.heightMax}/>
        </div>
        <PreferenceLayer title="Education" value={form.educationPref} onChange={(k,v) => setLayer("educationPref", k, v)} hint="e.g. Primary: MBA, MS / MPhil · Secondary: BS / BSc (Hons)"/>
        <PreferenceLayer title="Profession" value={form.professionPref} onChange={(k,v) => setLayer("professionPref", k, v)} hint="e.g. Government Service · Business / Entrepreneurship · Education / Teaching"/>
        <PreferenceLayer title="Country" value={form.countryPref} onChange={(k,v) => setLayer("countryPref", k, v)} hint="Pakistan, UAE, UK etc."/>
        <PreferenceLayer title="City" value={form.cityPref} onChange={(k,v) => setLayer("cityPref", k, v)} hint="Lahore, Faisalabad, Islamabad etc."/>
        <details style={detailsBox}><summary style={summaryStyle}><ChevronDown size={14}/>More matching criteria · مزید میچنگ شرائط</summary><PreferenceLayer title="Marital Status" value={form.maritalPref} onChange={(k,v) => setLayer("maritalPref", k, v)}/><PreferenceLayer title="Residence Status" value={form.residencePref} onChange={(k,v) => setLayer("residencePref", k, v)}/><PreferenceLayer title="Family Setup" value={form.familyPref} onChange={(k,v) => setLayer("familyPref", k, v)}/><PreferenceLayer title="Sect" value={form.sectPref} onChange={(k,v) => setLayer("sectPref", k, v)}/><PreferenceLayer title="Relocation" value={form.relocationPref} onChange={(k,v) => setLayer("relocationPref", k, v)}/><div className="grid2" style={grid2}><Field label="Minimum Monthly Income"><input inputMode="numeric" style={input} value={form.incomeMinimum} onChange={(e) => set("incomeMinimum", e.target.value.replace(/[^0-9]/g, ""))}/></Field><Importance value={form.incomeImportance} onChange={(v) => set("incomeImportance", v)}/></div></details>
        <Field label="Other Partner Expectations"><textarea rows={3} style={{ ...input, resize: "vertical" }} value={form.partnerNotes} onChange={(e) => set("partnerNotes", e.target.value)} placeholder="Add expectations that are not covered by structured criteria."/></Field>

        </div><div hidden={page!==5||relative}>
        <Section n="5" title="Privacy, Photo & Documents" subtitle="Sensitive media is uploaded for verification but never placed in the public profile."/>
        <div className="grid2" style={grid2}>
          <Field label="Photo Privacy"><select style={input} value={form.photoVisibility} onChange={(e) => set("photoVisibility", e.target.value)}>{PHOTO_PRIVACY_OPTIONS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></Field>
          <Field label="Contact Privacy"><select style={input} value={form.contactVisibility} onChange={(e) => set("contactVisibility", e.target.value)}>{CONTACT_PRIVACY_OPTIONS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></Field>
          <Toggle label="Allow broad city/region on anonymized match card" checked={form.broadLocation} onChange={(v) => set("broadLocation", v)}/>
          <Toggle label="Allow height on anonymized match card" checked={form.showHeight} onChange={(v) => set("showHeight", v)}/>
          <UploadBox title="Candidate Photo *" value={form.photoUrl} loading={Boolean(uploading.photoUrl)} accept="image/*" onChange={upload("photoUrl")} error={errors.photoUrl} image/>
          <UploadBox title="CNIC / B-Form — front * · شناختی کارڈ (سامنے)" value={form.cnicFrontUrl} loading={Boolean(uploading.cnicFrontUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("cnicFrontUrl")} error={errors.cnicFrontUrl}/>
          <UploadBox title="CNIC / B-Form — back * · شناختی کارڈ (پیچھے)" value={form.cnicBackUrl} loading={Boolean(uploading.cnicBackUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("cnicBackUrl")} error={errors.cnicBackUrl}/>


        </div>
        <p style={{...muted,marginTop:8}}>CNIC images are used only for identity verification by the authorised office. They are never shown to other candidates or shared anywhere.</p>
        <div style={{ marginTop: 12 }}><MultiImageUpload label="Other documents — education certificates, etc. (private) · دیگر دستاویزات / تعلیمی اسناد" images={form.additionalPhotos} onChange={(images) => set("additionalPhotos", images)}/></div>


        <details style={detailsBox}><summary style={summaryStyle}>Optional legal assistance · اختیاری قانونی معاونت</summary><LegalAssistanceRequest checked={form.legalAssistanceRequested ?? form.legalAssistanceExisting ?? false} onChange={v=>set("legalAssistanceRequested",v)}/></details>
        <details style={detailsBox}><summary style={summaryStyle}>Optional privacy & sharing permissions · اختیاری اجازت</summary><fieldset><legend>Anonymous introductions · اختیاری اجازت</legend>
          <Toggle label="Allow an anonymized summary in WhatsApp groups" checked={!!form.shareGroup} onChange={v=>set("shareGroup",v)}/>
          <Toggle label="Allow an anonymized summary with approved institutions" checked={!!form.shareInstitution} onChange={v=>set("shareInstitution",v)}/>
          <Toggle label="Include preferred age range" checked={!!form.shareAgeRange} onChange={v=>set("shareAgeRange",v)}/>
          <Toggle label="Include preferred education, profession and region" checked={!!form.sharePreferences} onChange={v=>set("sharePreferences",v)}/>
          <p>Withdraw permission to stop future exports. External copies cannot be recalled.</p>
        </fieldset></details>
        <div id="reference-step"/>
        </div><div hidden={page!==6||relative}>
        <Section n="6" title="Review & declaration · تصدیق اور اقرار" subtitle="Select any step above to correct the information before signing."/>
        <section style={{border:"1px solid #dce6df",borderRadius:10,padding:16,margin:"14px 0"}}>
          <h3 style={{color:GREEN,margin:"0 0 12px"}}>Review information before signing</h3>
          <div className="grid2" style={grid2}>{[["Candidate name",form.name],["Location",[form.city,form.province,form.country].filter(Boolean).join(", ")],["Education",form.education],["Profession",form.profession],["Employment",form.employmentType],["Organization type",form.employerType]].map(([label,value])=><div key={label} style={{background:"#f4f8f4",padding:12,borderRadius:8,overflowWrap:"anywhere"}}><small style={{color:"#526159"}}>{label}</small><div style={{fontWeight:700,marginTop:4}}>{value||"Not recorded"}</div></div>)}</div>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:12}}>{["Profile","Career","Family","Preferences","Privacy"].map((label,i)=><button key={label} type="button" style={secondaryLink} onClick={()=>go(i+1)}>Review {label}</button>)}</div>
        </section>
        {free&&<div role="status" style={{background:"#ecf8ef",border:"1px solid #9fd3ad",padding:14,borderRadius:8,marginBottom:16,color:GREEN,fontWeight:700}}>
          This service is currently FREE · یہ سروس فی الحال مفت ہے{quote?.freeUntil?` (free period until ${new Date(quote.freeUntil+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"})})`:""}. No payment or receipt is needed.
        </div>}
        {quote&&!free?<div className="grid2" style={{...grid2,marginBottom:16}}>{[["Service fee",quote.fee],["Verified receipts",quote.paid],["Outstanding",quote.due]].map(([label,value])=><div key={String(label)} style={{background:"#f4f8f4",padding:12,borderRadius:8}}><small>{label}</small><div style={{fontSize:18,fontWeight:700,color:GREEN}}>PKR {Number(value).toLocaleString("en-PK")}</div></div>)}</div>:quote?null:<p role="alert">Fee unavailable. Reload your saved draft to check the current amount.</p>}
        {!free&&<fieldset><legend>Payment timing · فیس کی ادائیگی</legend>
        {(["now","later"] as const).map(v=><label key={v} style={{display:"block",padding:10}}><input type="radio" name="timing" checked={form.timing===v} onChange={()=>set("timing",v)}/>{v==="now"?" Pay now · ابھی":" Pay later · بعد میں"}</label>)}
        {form.timing==="now"&&<div>          <PaymentInstructions settings={settings} status={settingsStatus} onRetry={refreshSettings} selectedMethod={form.paymentMethod} onSelectMethod={(method) => set("paymentMethod", method)} />
          <UploadBox title="Payment Slip / Receipt (can be added before approval)" value={form.paymentProofUrl} loading={Boolean(uploading.paymentProofUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("paymentProofUrl")}/></div>}</fieldset>}
        <Consent error={errors.candidateConsent} checked={form.candidateConsent} onChange={(v) => set("candidateConsent", v)}/>
        <div style={{border:`2px solid ${truth?"#16a34a":GOLD}`,borderRadius:10,padding:14,margin:"12px 0",background:truth?"#f0fdf4":"#fffbeb"}}>
          <strong style={{color:GREEN,fontSize:16}}>Affidavit · حلفیہ بیان {truth?"✓ signed":"(required)"}</strong>
          {truth?<p style={{...muted,margin:"6px 0 0"}}>Signed by {signer.name} ({signer.relation}). <button type="button" style={linkButton} onClick={()=>{sign(false);setAffidavitOpen(true)}}>Read again</button></p>
            :<div><p style={{...muted,margin:"6px 0 10px"}}>Before submitting, read and sign the affidavit that all information is true.</p><button type="button" style={affidavitButton} onClick={()=>setAffidavitOpen(true)}>Read and sign affidavit · حلفیہ بیان پڑھیں</button></div>}
        </div>
        {affidavitOpen&&<AffidavitDialog signer={signer} onSigner={setSigner} defaultName={form.name} onCancel={()=>setAffidavitOpen(false)} onSign={()=>{sign(true);setAffidavitOpen(false)}}/>}
        <Toggle label={free?"I understand this service is free for my case. If the Anjuman revises the fee, I will be asked to accept it first. میں سمجھتا/سمجھتی ہوں کہ میرے کیس کے لیے یہ سروس مفت ہے؛ فیس میں تبدیلی کی صورت میں پہلے میری منظوری لی جائے گی۔":"I accept the fee and will settle the balance before case closure. میں کیس بند ہونے سے پہلے بقایا فیس ادا کرنے کا پابند ہوں۔"} checked={obligation} onChange={acceptFee}/>
        <p style={{fontSize:14,lineHeight:1.6,color:GREEN}}>After successful submission, your private PDF summary and document controls appear on the confirmation screen. Nothing is sent automatically.</p>
        <div style={{ background: "#eef6ff", border: "1px solid #cfe4fb", color: "#315f7d", borderRadius: 9, padding: 12, fontSize: 14, lineHeight: 1.7, marginTop: 18 }}><ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 5 }}/>Compatibility scores are decision support, not a guarantee of suitability. Timeline and behavior answers are soft matching signals. Unknown information lowers confidence rather than automatically counting as a mismatch.</div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22, flexWrap: "wrap" }}><Link to="/matrimonial" style={secondaryLink}>Cancel</Link><button type="submit" disabled={saving || draftInFlight || Boolean(draftError) || Object.values(uploading).some(Boolean)} style={{ ...primaryButton, opacity: saving ? .6 : 1 }}>{saving ? <><Loader2 size={14} className="spin"/> Saving...</> : <><Heart size={14}/> Save & Submit for Review</>}</button></div>
        </div>
        <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:18}}>
        {page>1&&<button type="button" style={primaryButton} onClick={()=>go(page-1)}>Previous · واپس</button>}
        {page<(relative?4:6)&&<button type="button" style={primaryButton} onClick={()=>go(page+1)}>Next · آگے</button>}
        {loadedForm.current===form&&!draftInFlight&&!draftError&&<Link style={secondaryLink} to="/matrimonial">Exit · محفوظ</Link>}
        </div>
      </form>
    </section>
    <Responsive/>
  </div>;
}

function Section({ n, title: text, subtitle }: { n: string; title: string; subtitle: string }) { return <div style={{ borderBottom: "1px solid #eee", paddingBottom: 9, margin: "27px 0 15px" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ width: 25, height: 25, display: "grid", placeItems: "center", background: GREEN, color: "white", borderRadius: "50%", fontSize: 14, fontWeight: 900 }}>{n}</span><h3 style={{ margin: 0, color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 18 }}>{text}</h3></div><p style={{ margin: "5px 0 0 33px", color: "#777", fontSize: 14, lineHeight: 1.55 }}>{subtitle}</p></div>; }
function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) { return <div data-error={error ? "true" : undefined}><label style={labelStyle}>{label}</label>{children}{error && <div style={{ color: "#b91c1c", fontSize: 14, marginTop: 4 }}>{error}</div>}</div>; }
function Consent({ checked, onChange, error }: { checked: boolean; onChange: (v:boolean)=>void; error?: string }) { return <div data-error={error ? "true" : undefined} style={{ border: `1px solid ${error ? "#ef4444" : "#d8e5dc"}`, background: "#f7fbf8", borderRadius: 9, padding: 12, marginTop: 8 }}><label style={{ display: "flex", gap: 9, alignItems: "flex-start", cursor: "pointer", color: "#46544b", fontSize: 15, lineHeight: 1.6 }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3 }}/><span><strong style={{ color: GREEN }}>Candidate consent *</strong><br/>I am the adult candidate and voluntarily consent to creation of my own profile and review of my information. No family representative may confirm this on my behalf.<br/><small lang="ur" dir="rtl" style={{display:"block",marginTop:3,color:"#708078"}}>صرف بالغ امیدوار اپنی آزادانہ رضامندی دے سکتا ہے۔ خاندان کا کوئی فرد اس کی جگہ رضامندی نہیں دے سکتا۔</small></span></label>{error && <div style={{ color: "#b91c1c", fontSize: 14, marginTop: 5 }}>{error}</div>}</div>; }
function Importance({ value, onChange }: { value: string; onChange: (v:string)=>void }) { return <Field label="Importance"><select style={input} value={value} onChange={(e) => onChange(e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>; }
function RangePreference({ title, min, max, importance, onMin, onMax, onImportance, error }: any) { return <div style={{ border: "1px solid #ece7de", borderRadius: 10, padding: 12 }}><strong style={{ color: GREEN, fontSize: 15 }}>{title}</strong><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}><input placeholder="Min" inputMode="numeric" style={input} value={min} onChange={(e) => onMin(e.target.value.replace(/[^0-9]/g,""))}/><input placeholder="Max" inputMode="numeric" style={inputError(error)} value={max} onChange={(e) => onMax(e.target.value.replace(/[^0-9]/g,""))}/></div><select style={{ ...input, marginTop: 8 }} value={importance} onChange={(e) => onImportance(e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select>{error && <div style={{ color: "#b91c1c", fontSize: 14, marginTop: 4 }}>{error}</div>}</div>; }
function PreferenceLayer({ title: text, value, onChange, hint }: { title: string; value: Layer; onChange: (k:keyof Layer,v:string)=>void; hint?: string }) { return <div style={{ border: "1px solid #ece7de", borderRadius: 10, padding: 13, marginBottom: 10 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}><strong style={{ color: GREEN, fontSize: 15 }}>{text}</strong><select style={{ ...input, width: 160 }} value={value.importance} onChange={(e) => onChange("importance", e.target.value)}>{IMPORTANCE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></div>{hint && <div style={{ color: "#999", fontSize: 14, margin: "5px 0" }}>{hint}</div>}<div className="pref-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginTop: 8 }}><input style={input} placeholder="Primary · پہلی ترجیح" value={value.primary} onChange={(e) => onChange("primary", e.target.value)}/><input style={input} placeholder="Secondary · دوسری ترجیح" value={value.secondary} onChange={(e) => onChange("secondary", e.target.value)}/><input style={input} placeholder="Acceptable · قابلِ قبول" value={value.acceptable} onChange={(e) => onChange("acceptable", e.target.value)}/></div></div>; }
function Toggle({ label, checked, onChange }: { label:string; checked:boolean; onChange:(v:boolean)=>void }) { return <label style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #e4e9e5", borderRadius: 8, padding: 11, color: "#556059", fontSize: 14, cursor: "pointer" }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}/>{label}</label>; }
function UploadBox({ title: text, value, loading, accept, onChange, error, image = false }: any) { return <div data-error={error ? "true" : undefined}><label style={labelStyle}>{text}</label><label style={{ minHeight: 112, border: `2px dashed ${error ? "#ef4444" : value ? GOLD : "#ccd8cf"}`, borderRadius: 9, display: "grid", placeItems: "center", cursor: "pointer", background: value ? "#fff9ef" : "#fafbf9", padding: 9, textAlign: "center" }}>{loading ? <Loader2 className="spin"/> : value ? (image ? <img src={value} alt="Private candidate preview" style={{ maxHeight: 95, maxWidth: "100%", objectFit: "contain" }}/> : <div style={{ color: GREEN, fontWeight: 800 }}><FileCheck2 size={20}/><div style={{ fontSize: 14 }}>File uploaded · click to replace</div></div>) : <div style={{ color: "#888", fontSize: 14 }}><Upload size={20}/><div>Click to upload</div></div>}<input type="file" accept={accept} style={{ display: "none" }} onChange={onChange}/></label>{error && <div style={{ color: "#b91c1c", fontSize: 14, marginTop: 4 }}>{error}</div>}</div>; }
function Responsive() { return <style>{`@keyframes spin{to{transform:rotate(360deg)}} .spin{animation:spin .9s linear infinite}.mat-registration-form [hidden]{display:none!important}.mat-registration-form button:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}@media(max-width:760px){.mat-registration-form{padding:16px!important}.grid2,.pref-grid,.timeline-grid,.readiness-grid,.payment-account-grid{grid-template-columns:1fr!important}.grid2>[style*="span 2"]{grid-column:span 1!important}input,select,textarea{font-size:16px!important}}`}</style>; }
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid rgba(26,77,46,.25)", borderRadius: 9, padding: "12px 13px", background: "white", color: "#26352d", fontSize: 17, minHeight:44 };
const inputError = (error?: string): React.CSSProperties => error ? { ...input, borderColor: "#ef4444", boxShadow: "0 0 0 2px rgba(239,68,68,.08)" } : input;
const labelStyle: React.CSSProperties = { display: "block", color: GREEN, fontSize: 16, fontWeight: 800, marginBottom: 7, lineHeight: 1.4 };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 };
const card: React.CSSProperties = { background: "white", border: "1px solid #e9e3da", borderRadius: 15, padding: 26, boxShadow: "0 6px 28px rgba(0,0,0,.055)" };
const title: React.CSSProperties = { color: GREEN, fontFamily: "'Playfair Display', serif", margin: "12px 0 8px" };
const muted: React.CSSProperties = { color: "#555", fontSize: 15, lineHeight: 1.7 };
const primaryButton: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 15px", textDecoration: "none", fontSize: 14, fontWeight: 800, minHeight:44, cursor: "pointer" };
const secondaryLink: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: "white", color: GREEN, border: "1px solid #d5ded8", borderRadius: 8, padding: "9px 14px", textDecoration: "none", fontSize: 15, fontWeight: 800 };
const detailsBox: React.CSSProperties = { border: "1px solid #e8e3da", borderRadius: 10, padding: "0 13px", marginBottom: 12 };
const summaryStyle: React.CSSProperties = { padding: "14px 0", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, color: GREEN, fontWeight: 800, fontSize: 16 };
const errorBox: React.CSSProperties = { background: "#fee2e2", color: "#b91c1c", border: "1px solid #fecaca", borderRadius: 9, padding: 14, marginBottom: 14, lineHeight: 1.6, fontSize: 15 };

// AEA-MAT-03: the affidavit (حلفیہ بیان) is read in full and signed in a dialog before submission.
function AffidavitDialog({ signer, onSigner, defaultName, onCancel, onSign }: { signer: { name: string; relation: string; read: boolean }; onSigner: (s: { name: string; relation: string; read: boolean }) => void; defaultName: string; onCancel: () => void; onSign: () => void }) {
  const name = signer.name || (signer.relation === "Self" ? defaultName : "");
  const ready = signer.read && name.trim().length >= 3;
  return <div role="dialog" aria-modal="true" aria-labelledby="affidavit-title" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "grid", placeItems: "center", padding: 12 }}>
    <div style={{ background: "white", borderRadius: 14, maxWidth: 720, width: "100%", maxHeight: "92vh", overflowY: "auto", padding: "22px 20px", boxShadow: "0 20px 60px rgba(0,0,0,.3)" }}>
      <h2 id="affidavit-title" style={{ color: GREEN, margin: "0 0 4px", fontSize: 22 }}>حلفیہ بیان · Affidavit</h2>
      <p style={{ ...muted, marginTop: 0 }}>Anjuman-e-Araian Faisalabad · Matrimonial service · version {AFFIDAVIT_VERSION}</p>
      <div dir="rtl" lang="ur" style={{ fontFamily: '"Noto Nastaliq Urdu","Noto Naskh Arabic","Jameel Noori Nastaleeq",serif', fontSize: 19, lineHeight: 2.1, background: "#faf7f2", border: "1px solid #e9dfc9", borderRadius: 10, padding: "12px 16px" }}>
        <p style={{ margin: "0 0 6px" }}>میں <b>{name || "________"}</b> ({signer.relation === "Self" ? "امیدوار خود" : signer.relation})، {AFFIDAVIT_UR[0]}</p>
        <ol style={{ margin: 0, paddingInlineStart: 26 }}>{AFFIDAVIT_UR.slice(1).map((line, i) => <li key={i}>{line}</li>)}</ol>
      </div>
      <details style={{ marginTop: 10 }}><summary style={{ cursor: "pointer", color: GREEN, fontWeight: 700, fontSize: 15 }}>English translation</summary>
        <p style={{ fontSize: 15, lineHeight: 1.7, margin: "8px 0 4px" }}>{AFFIDAVIT_EN[0]}</p>
        <ol style={{ fontSize: 15, lineHeight: 1.7, margin: 0 }}>{AFFIDAVIT_EN.slice(1).map((line, i) => <li key={i}>{line}</li>)}</ol>
      </details>
      <div className="grid2" style={{ ...grid2, marginTop: 14 }}>
        <Field label="Signed by · دستخط کنندہ"><select style={input} value={signer.relation} onChange={e => onSigner({ ...signer, relation: e.target.value })}>{AFFIDAVIT_RELATIONS.map(r => <option key={r} value={r}>{r === "Self" ? "Candidate (self) · امیدوار خود" : r}</option>)}</select></Field>
        <Field label="Full name of signer · مکمل نام"><input style={input} value={name} onChange={e => onSigner({ ...signer, name: e.target.value })}/></Field>
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 14, fontSize: 16, lineHeight: 1.6, cursor: "pointer" }}>
        <input type="checkbox" style={{ width: 22, height: 22, marginTop: 3, flexShrink: 0 }} checked={signer.read} onChange={e => onSigner({ ...signer, name, read: e.target.checked })}/>
        <span>میں نے یہ حلفیہ بیان پڑھ لیا ہے، سمجھ لیا ہے اور اس سے متفق ہوں۔ · I have read, understood and agree to this affidavit.</span>
      </label>
      <p style={{ ...muted, fontSize: 13 }}>The date, time, signer and affidavit version are recorded with your application.</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
        <button type="button" style={secondaryLink} onClick={onCancel}>Cancel</button>
        <button type="button" disabled={!ready} style={{ ...affidavitButton, opacity: ready ? 1 : .5 }} onClick={() => { onSigner({ ...signer, name: name.trim() }); onSign(); }}>Sign affidavit · دستخط کریں</button>
      </div>
    </div>
  </div>;
}
const subHead: React.CSSProperties = { color: GREEN, fontSize: 18, margin: "22px 0 10px", fontWeight: 800 };
const affidavitButton: React.CSSProperties = { background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "12px 18px", minHeight: 48, fontWeight: 800, fontSize: 16, cursor: "pointer" };
const linkButton: React.CSSProperties = { background: "none", border: 0, color: GREEN, textDecoration: "underline", cursor: "pointer", fontSize: "inherit", padding: 0 };
