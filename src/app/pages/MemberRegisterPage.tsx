import { DollarFee, rs, rupeesOf, useDollarRate } from "../components/DollarFee";
import { countryName } from "../lib/countries";
import { COUNTRY_CHOICES } from "../lib/countries";
import { isOverseasCategory } from "../lib/membershipCategory";
import { HeardAbout } from "../components/HeardAbout";
import { ChildGender } from "../components/ChildGender";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { CheckCircle, Upload, User, Phone, BookOpen, FileText, Users, UserCheck } from "lucide-react";
import {
  provinces,
  bloodGroups,
  educationLevels,
  childEducationLevels,
  occupations,
  relationships,
  blankFamily,
  casteBiradariSuggestions,
  religiousSectSuggestions,
  joinStructuredOption,
  searchReferralMembers,
} from "../lib/memberStore";
import type { MembershipType, FamilyInfo, MemberChild, ReferralCandidate } from "../lib/memberStore";
import { citiesForProvince, districtForCity } from "../lib/pakistanLocations";
import { useSiteSettings } from "../lib/useSiteSettings";
import { PaymentInstructions } from "../components/PaymentInstructions";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { ApiError, apiClient } from "../lib/apiClient";
import { uploadFile } from "../lib/upload";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { publicTiers } from "../lib/settingsStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  border: "1px solid rgba(26,77,46,0.2)",
  borderRadius: 10,
  minHeight:44,
  fontSize: 15,
  boxSizing: "border-box",
  fontFamily: "'Lato', sans-serif",
  backgroundColor: "white",
};
const labelStyle: React.CSSProperties = { display: "block", color: GREEN, fontSize: 13, fontWeight: 700, marginBottom: 6 };
const steps = ["Personal Info", "Contact and Location", "Education and Work", "Membership", "Family Info", "Documents"];

function StepIndicator({ current }: { current: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 34, flexWrap: "wrap", gap: 4 }}>
      {steps.map((label, i) => (
        <div key={label} style={{ display: "flex", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ width: 34, height: 34, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: i < current ? GREEN : i === current ? GOLD : "#e5e7eb", color: i <= current ? "white" : "#9ca3af", fontWeight: 700, fontSize: 13 }}>
              {i < current ? <CheckCircle size={15} /> : i + 1}
            </div>
            <span style={{ fontSize: 12, color: i === current ? GREEN : "#526159", marginTop: 4, fontWeight: i === current ? 700 : 400, whiteSpace: "nowrap" }}>{label}</span>
          </div>
          {i < steps.length - 1 && <div style={{ width: 32, height: 2, backgroundColor: i < current ? GREEN : "#e5e7eb", margin: "0 4px", marginBottom: 20 }} />}
        </div>
      ))}
    </div>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      {children}
      {hint && <p style={{ color: "#4a584f", fontSize: 14, lineHeight: 1.5, margin: "5px 0 0" }}>{hint}</p>}
      {error && <p style={{ color: "#dc2626", fontSize: 12, margin: "5px 0 0" }}>{error}</p>}
    </div>
  );
}

function SectionHead({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, paddingBottom: 14, borderBottom: "2px solid #f5f5f5" }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: "#f0f7f3", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={18} color={GREEN} /></div>
      <div>
        <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, margin: 0 }}>{title}</h3>
        {subtitle && <p style={{ color: "#4a584f", fontSize: 15, margin: "3px 0 0" }}>{subtitle}</p>}
      </div>
    </div>
  );
}

const newChild = (): MemberChild => ({ fullName: "", dob: "", education: "Not Started" });

export function MemberRegisterPage() {
  const t = usePageText("headings");
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { settings, status: settingsStatus, refresh: refreshSettings } = useSiteSettings();
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const [saveState, setSaveState] = useState<"loading" | "saved" | "saving" | "error">("loading");
  const hydrated = useRef(false);
  const [draftReady,setDraftReady]=useState(false);
  const [loadRetry,setLoadRetry]=useState(0);
  const [saveRetry,setSaveRetry]=useState(0);
  const [saveInFlight,setSaveInFlight]=useState(false);
  const saveBusy=useRef(false), savePaused=useRef(false), submitting=useRef(false);
  const savedSnapshot=useRef("");

  const [form, setForm] = useState({
    fullName: "", fatherName: "", cnic: "", dob: "", gender: "Male", bloodGroup: "O+",
    email: localStorage.getItem("araian_verified_email") || "", phone: "", whatsapp: "",
    address: "", localArea: "", city: "Faisalabad", district: "Faisalabad", province: "Punjab", country: "Pakistan",
    occupation: "Agriculture", occupationDetail: "", education: "Bachelor's", educationDetail: "",
    designation: "", institutionName: "", businessName: "", memberCell: "male" as "male" | "women",
    membershipType: "ordinary" as MembershipType,
    paymentSenderName: "", paymentMethod: "Bank Transfer", paymentReference: "",
    photoUrl: "", cnicFrontUrl: "", cnicBackUrl: "", paymentProofUrl: "", additionalPhotos: [] as string[]
  });
  const [reminder, setReminder] = useState("");

  async function changeReminder(enabled: boolean) {
    setReminder("Saving…");
    try {
      await apiClient("/forms/membership", { method: "POST", body: JSON.stringify({ registrationReminder: enabled }) });
      setReminder(enabled ? "Reminder requested." : "Registration reminders stopped.");
    } catch { setReminder("Could not change reminders. Please check your registration status or contact the office."); }
  }
  const [family, setFamily] = useState<FamilyInfo>(blankFamily());
  const [children, setChildren] = useState<MemberChild[]>([]);
  const [referralQuery, setReferralQuery] = useState("");
  const [referralResults, setReferralResults] = useState<ReferralCandidate[]>([]);
  const [selectedReferrer, setSelectedReferrer] = useState<ReferralCandidate | null>(null);
  const [referralLoading, setReferralLoading] = useState(false);

  useEffect(() => {
    if (!authenticated) return;
    let active=true;
    hydrated.current=false;setDraftReady(false);setSaveState("loading");
    apiClient<any>("/forms/membership",{cache:"no-store"}).then((draft) => {
      if(!active)return;
      if (draft?.status === "submitted" || draft?.submittedAt) {
        setDone(true);
        return;
      }

      if (draft?.data) {
        if (draft.data.form) setForm((old) => ({ ...old, ...draft.data.form }));
        if (draft.data.family) setFamily((old) => ({ ...old, ...draft.data.family }));
        if (Array.isArray(draft.data.children)) setChildren(draft.data.children);
        if (draft.data.selectedReferrer) setSelectedReferrer(draft.data.selectedReferrer);
        if (typeof draft.currentStep === "number") setStep(Math.min(5, draft.currentStep));
      }
      // A link from the overseas page names the country: /member/register?country=Canada
      const asked = countryName(new URLSearchParams(window.location.search).get("country") || "");
      if (asked && asked !== "Pakistan") { onCountryChange(asked); window.history.replaceState(window.history.state, "", window.location.pathname); }
      setSaveState("saved");
      hydrated.current = true;setDraftReady(true);savePaused.current=false;
    }).catch((e) => {
      if(!active)return;
      setSaveState("error");
      if (e instanceof ApiError && e.status === 401) {
        setAuthenticated(false);
        localStorage.removeItem("araian_member_token");
      }
    });
    return ()=>{active=false;};
  }, [authenticated,loadRetry]);

  useEffect(() => {
    if (!authenticated || !draftReady || !hydrated.current || done || loading || submitting.current || saveBusy.current || savePaused.current) return;
    const payload=JSON.stringify({data:{form,family,children,selectedReferrer},currentStep:step,status:"incomplete"});
    if(payload===savedSnapshot.current)return;
    setSaveState("saving");
    const timer=window.setTimeout(()=>{
      if(saveBusy.current||savePaused.current||submitting.current)return;
      saveBusy.current=true;setSaveInFlight(true);
      apiClient("/forms/membership",{method:"PUT",body:payload})
        .then(()=>{savedSnapshot.current=payload;setSaveState("saved");})
        .catch(()=>{savePaused.current=true;setSaveState("error");})
        .finally(()=>{saveBusy.current=false;setSaveInFlight(false);});
    },800);
    return ()=>window.clearTimeout(timer);
  }, [form,family,children,selectedReferrer,step,authenticated,draftReady,done,loading,saveInFlight,saveRetry]);

  useEffect(() => {
    const q = referralQuery.trim();
    if (selectedReferrer || q.length < 2) { setReferralResults([]); return; }
    const timer = window.setTimeout(async () => {
      setReferralLoading(true);
      try { setReferralResults(await searchReferralMembers(q)); }
      catch { setReferralResults([]); }
      finally { setReferralLoading(false); }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [referralQuery, selectedReferrer]);

  const set = (k: keyof typeof form, v: any) => {
    setForm((f) => ({ ...f, [k]: v } as any));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const setFam = (k: keyof FamilyInfo, v: string) => setFamily((f) => ({ ...f, [k]: v }));

  const home = form.country === "Pakistan";
  // Someone abroad sees the overseas categories, someone in Pakistan the others.
  const tiers = (() => { const all = publicTiers(settings.membershipTiers), own = all.filter((tier) => isOverseasCategory(tier.type) !== home); return own.length ? own : all; })();
  useEffect(() => { if (tiers.length && !tiers.some((tier) => tier.type === form.membershipType)) setForm((old) => ({ ...old, membershipType: tiers[0].type as MembershipType })); }, [form.country, form.membershipType, tiers.map((tier) => tier.type).join()]);
  const onCountryChange = (country: string) => { setForm((old) => country === "Pakistan" ? { ...old, country, province: "Punjab", city: "Faisalabad", district: "Faisalabad" } : old.country === "Pakistan" ? { ...old, country, province: "", city: "", district: "" } : { ...old, country }); setErrors((e) => ({ ...e, city: "" })); };
  const chosenTier = tiers.find((tier) => tier.type === form.membershipType), dollars = tiers.some((tier) => tier.currency === "USD"), usd = useDollarRate(dollars);
  const provinceCities = home ? citiesForProvince(form.province) : [];
  const onProvinceChange = (province: string) => {
    const allowed = citiesForProvince(province);
    setForm((old) => {
      const city = allowed.includes(old.city) ? old.city : "";
      return { ...old, province, city, district: city ? districtForCity(city) : "" };
    });
    setErrors((e) => ({ ...e, city: "" }));
  };

  const onCityChange = (city: string) => {
    setForm((old) => ({ ...old, city, district: old.country === "Pakistan" ? districtForCity(city) : "" }));
    setErrors((e) => ({ ...e, city: "" }));
  };

  const setChildrenCount = (raw: string) => {
    const count = Math.max(0, Math.min(20, Number(raw) || 0));
    setFamily((f) => ({ ...f, childrenCount: String(count) }));
    setChildren((old) => Array.from({ length: count }, (_, i) => old[i] || newChild()));
  };

  const setChild = (index: number, key: keyof MemberChild, value: string) => {
    setChildren((old) => old.map((child, i) => i === index ? { ...child, [key]: value } : child));
  };

  const handleBlur = (field: keyof typeof form) => {
    const errs = { ...errors };
    if (field === "cnic" && form.cnic && !/^\d{13}$/.test(form.cnic.replace(/-/g, ""))) errs.cnic = "Enter a valid 13-digit CNIC (e.g. 35201-1234567-1).";
    if (field === "phone" && form.phone && !/^\+?[0-9]{10,15}$/.test(form.phone.replace(/[\s-]/g, ""))) errs.phone = "Enter a valid phone number (e.g. +92 300 1234567).";
    setErrors(errs);
  };

  const handleFile = (key: keyof typeof form) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxSourceBytes = file.type.startsWith("image/") ? 12 * 1024 * 1024 : 4 * 1024 * 1024;
    if (file.size > maxSourceBytes) {
      setErrors((err) => ({ ...err, [key]: file.type.startsWith("image/") ? "Image source must be 12 MB or smaller." : "File must be under 4 MB." }));
      return;
    }
    setUploading((u) => ({ ...u, [String(key)]: true }));
    try { set(key, await uploadFile(file, `member-${String(key)}`)); }
    catch (err: any) { setErrors((prev) => ({ ...prev, [String(key)]: err?.message || "Upload failed. Please try again." })); }
    finally { setUploading((u) => ({ ...u, [String(key)]: false })); e.target.value = ""; }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (step === 0) {
      if (!form.fullName.trim()) errs.fullName = "Full name is required.";
      if (!form.fatherName.trim()) errs.fatherName = "Father's name is required.";
      if (!/^\d{13}$/.test(form.cnic.replace(/-/g, ""))) errs.cnic = "Enter a valid 13-digit CNIC.";
      if (!form.dob) errs.dob = "Date of birth is required.";
    }
    if (step === 1) {
      if (!/\S+@\S+\.\S+/.test(form.email)) errs.email = "A verified email is required.";
      if (!/^\+?[0-9]{10,15}$/.test(form.phone.replace(/[\s-]/g, ""))) errs.phone = "Enter a valid phone number.";
      if (!form.city.trim()) errs.city = "City / town is required.";
      if (!form.address.trim()) errs.address = "Full address is required.";
    }
    if (step === 4) {
      children.forEach((child, index) => {
        if (!child.fullName.trim()) errs[`child_${index}`] = `Enter the name of child ${index + 1}.`;
      });
    }
    if (step === 5) {
     if (!form.photoUrl) errs.photoUrl = "Please upload your profile photograph.";
      if (!form.cnicFrontUrl) errs.cnicFrontUrl = "CNIC Front image is required.";
      if (!form.cnicBackUrl) errs.cnicBackUrl = "CNIC Back image is required.";
      if (!form.paymentProofUrl) errs.paymentProofUrl = "Payment proof is required.";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const next = () => { if (!Object.values(uploading).some(Boolean) && validate()) setStep((s) => s + 1); };
  const back = () => setStep((s) => Math.max(0, s - 1));

  const submit = async () => {
    if (!draftReady || saveBusy.current || submitting.current || loading || Object.values(uploading).some(Boolean) || !validate()) return;
    submitting.current=true;setLoading(true);
    try {
      const formattedCnic = form.cnic.replace(/-/g, "").replace(/^(\d{5})(\d{7})(\d{1})$/, "$1-$2-$3");
      await apiClient("/members/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: form.fullName,
          fatherName: form.fatherName,
          cnic: formattedCnic,
          dob: form.dob,
          gender: form.gender.toLowerCase(),
          bloodGroup: form.bloodGroup,
          email: form.email,
          phone: form.phone,
          whatsapp: form.whatsapp || form.phone,
          whatsappPublic: false,
          address: form.address,
          localArea: form.localArea,
          city: form.city,
          district: home ? districtForCity(form.city) : "", country: form.country,
          province: form.province,
          occupation: joinStructuredOption(form.occupation, form.occupationDetail),
          education: joinStructuredOption(form.education, form.educationDetail),
          designation: form.designation,
          institutionName: form.institutionName,
          businessName: form.businessName,
          memberCell: form.memberCell,
          membershipType: form.membershipType,
          familyInfoPublic: false,
          referrerMemberId: selectedReferrer?.id || null,
          photoUrl: form.photoUrl,
          cnicFrontUrl: form.cnicFrontUrl,
          cnicBackUrl: form.cnicBackUrl,
          paymentProofUrl: form.paymentProofUrl,
          paymentSenderName: form.paymentSenderName,
          paymentMethod: form.paymentMethod,
          paymentReference: form.paymentReference,
          additionalPhotos: form.additionalPhotos,
          familyInfo: { ...family, childrenCount: String(children.length), childrenDetails: "" },
          children: children.map(({ fullName, dob, education, gender }) => ({ fullName, dob, education, gender: gender || "" })),
        })
      });
      setDone(true);
    } catch (e: any) {
      if (e.details) {
        const apiErrors: Record<string, string> = {};
        for (const [key, msgs] of Object.entries(e.details)) apiErrors[key] = (msgs as string[])[0];
        setErrors(apiErrors);
      } else alert("Registration failed: " + (e.message || "Please try again."));
    } finally { submitting.current=false;setLoading(false); }
  };

  if (!authenticated) {
    return <div><PageHeader title="Member Registration" subtitle="Sign in once, then your registration saves automatically" breadcrumb={["Home", "Member Portal", "Register"]} /><section style={{ maxWidth: 480, margin: "48px auto", padding: "0 24px" }}><div style={{ background: "white", borderRadius: 14, padding: 32, boxShadow: "0 6px 30px rgba(0,0,0,.08)" }}><h2 style={{ color: GREEN, marginTop: 0 }}>Start or resume your form</h2><p style={{ color: "#33413a", fontSize: 16, lineHeight: 1.6 }}>Sign in first. Your email is then filled in, and everything you write is saved.</p><PasswordlessSignIn onAuthenticated={(session) => { set("email", session.user.email); setAuthenticated(true); }} compact /></div></section></div>;
  }

  if (done) {
    return <div><PageHeader title="Registration Submitted" breadcrumb={["Home", "Member Portal", "Register"]} /><div style={{ maxWidth: 560, margin: "70px auto", padding: "0 24px", textAlign: "center" }}><div style={{ width: 78, height: 78, borderRadius: "50%", background: "#dcfce7", display: "grid", placeItems: "center", margin: "0 auto 22px" }}><CheckCircle size={38} color="#15803d" /></div><h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif" }}>Application Received</h2><p style={{ color: "#555", lineHeight: 1.8 }}>Your application is on file. Finance verifies payment before membership approval. Sign in to check your current status.</p><Link to="/member/login" style={{ display: "inline-block", marginTop: 18, background: GREEN, color: "white", padding: "11px 24px", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Member Login</Link></div></div>;
  }

  if (!draftReady) return <div><PageHeader title="Member Registration"/><section className="aea-form-shell" style={{maxWidth:680,margin:"32px auto",padding:24}}><p role="status">{saveState==="error"?"Your saved registration could not be loaded. No changes have been written.":"Restoring your saved registration…"}</p>{saveState==="error"&&<button type="button" className="aea-retry" onClick={()=>setLoadRetry(n=>n+1)}>Retry loading</button>}</section></div>;
  return (
    <div className="aea-form-page">
      <PageHeader title={t.register_title} subtitle={t.register_subtitle} breadcrumb={["Home", "Member Portal", "Register"]} />
      <section style={{ maxWidth: 820, margin: "0 auto", padding: "42px 24px" }}>
        <div className="aea-save-status" role="status">{saveState==="saving"?"Saving changes…":saveState==="saved"?"All changes saved to your account":saveState==="error"?"Save not confirmed. Check connection and retry.":"Restoring saved form…"}{saveState==="error"&&<button type="button" className="aea-retry" onClick={()=>{savePaused.current=false;setSaveRetry(n=>n+1);}}>Retry save</button>}</div>
        {<div style={{marginBottom:20}}>
          {import.meta.env.VITE_MEMBERSHIP_INTEREST_ENABLED === "true" && <button type="button" disabled={reminder==="Saving…"} onClick={()=>changeReminder(true)}>Send up to two reminders, 10 days apart, while my application is incomplete</button>}
          <button type="button" disabled={reminder==="Saving…"} onClick={()=>changeReminder(false)}>Stop registration reminders</button>
          <div role="status">{reminder}</div>
        </div>}
        <StepIndicator current={step} />
        <div style={{ backgroundColor: "white", borderRadius: 14, padding: "clamp(16px,4vw,34px)", boxShadow: "0 4px 24px rgba(0,0,0,0.07)", border: "1px solid rgba(26,77,46,0.08)" }}>

          {step === 0 && <div><SectionHead icon={User} title="Personal Information" />{!home && <p role="status" style={{ background: "#e4f0e8", borderRadius: 10, padding: "12px 16px", margin: "0 0 18px", color: "#1f2b24", fontSize: 16, lineHeight: 1.6 }}><strong style={{ color: GREEN }}>Overseas membership, {form.country}.</strong> The fee is in dollars. You can change the country in the next step.</p>}<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid">
            <div style={{ gridColumn: "span 2", display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 12 }}><div style={{ width: 96, height: 96, borderRadius: "50%", background: "#f5f5f5", border: `2px dashed ${GOLD}`, display: "grid", placeItems: "center", overflow: "hidden", marginBottom: 10 }}>{form.photoUrl ? <img src={form.photoUrl} alt="Profile" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <User size={30} color="#aaa" />}</div><label style={{ backgroundColor: "#f0f7f3", color: GREEN, padding: "8px 15px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Upload Profile Photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile("photoUrl")} style={{ display: "none" }} /></label></div>
            <Field label="Full Name *" error={errors.fullName}><input style={inputStyle} value={form.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
            <Field label="Father's Name *" error={errors.fatherName}><input style={inputStyle} value={form.fatherName} onChange={(e) => set("fatherName", e.target.value)} /></Field>
            <Field label="CNIC or NICOP Number *" error={errors.cnic}><input style={inputStyle} value={form.cnic} onChange={(e) => set("cnic", e.target.value)} onBlur={() => handleBlur("cnic")} placeholder="35201-1234567-1" maxLength={15} /></Field>
            <Field label="Date of Birth *" error={errors.dob}><input type="date" style={inputStyle} value={form.dob} onChange={(e) => set("dob", e.target.value)} /></Field>
            <Field label="Gender *"><select style={inputStyle} value={form.gender} onChange={(e) => set("gender", e.target.value)}><option>Male</option><option>Female</option><option>Other</option></select></Field>
            <Field label="Blood Group"><select style={inputStyle} value={form.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)}>{bloodGroups.map((b) => <option key={b}>{b}</option>)}</select></Field>
          </div></div>}

          {step === 1 && <div><SectionHead icon={Phone} title="Contact and Location" subtitle="Choose your country first, then your city and area." /><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid">
            <Field label="Verified Email Address *"><input type="email" readOnly style={{ ...inputStyle, background: "#f0f7f3" }} value={form.email} /></Field>
            <Field label="Phone Number *" error={errors.phone}><input type="tel" style={inputStyle} value={form.phone} onChange={(e) => set("phone", e.target.value)} onBlur={() => handleBlur("phone")} placeholder="+92 300 000 0000" /></Field>
            <Field label="WhatsApp Number" hint="Leave blank if it is the same as your phone number."><input type="tel" style={inputStyle} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} /></Field>
            <Field label="Country where you live * · ملک" hint={home ? "Living abroad? Choose your country. You then show in the overseas list of that country." : `You will show in the overseas list of ${form.country}.`}><select aria-label="Country where you live" style={inputStyle} value={form.country} onChange={(e) => onCountryChange(e.target.value)}>{COUNTRY_CHOICES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            {home ? <Field label="Province / Region *"><select style={inputStyle} value={form.province} onChange={(e) => onProvinceChange(e.target.value)}>{provinces.map((p) => <option key={p}>{p}</option>)}</select></Field> : <Field label="State / Province (optional)"><input style={inputStyle} value={form.province} onChange={(e) => set("province", e.target.value)} /></Field>}
            <Field label="City / Town *" error={errors.city} hint={home ? "Choose from the list, or write a smaller town yourself." : "Write the city where you live."}><input list="province-cities" style={inputStyle} value={form.city} onChange={(e) => onCityChange(e.target.value)} /><datalist id="province-cities">{provinceCities.map((x) => <option key={x} value={x} />)}</datalist></Field>
            <Field label="Local Area / Tehsil / Town / Village" hint="Examples: Iqbal Town, Samundri, Mamu Kanjan, Chak 456 GB."><input style={inputStyle} value={form.localArea} onChange={(e) => set("localArea", e.target.value)} placeholder="Area, tehsil, town, village or chak" /></Field>
            <div style={{ gridColumn: "span 2" }}><Field label="Full Address *" error={errors.address}><textarea rows={2} style={{ ...inputStyle, resize: "vertical" }} value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="House / street / road / area and any other details" /></Field></div>
          </div></div>}

          {step === 2 && <div><SectionHead icon={BookOpen} title="Education and Occupation" /><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid">
            <Field label="Highest Education"><select style={inputStyle} value={form.education} onChange={(e) => set("education", e.target.value)}>{educationLevels.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label={form.education==="Other"?"Specify other qualification":"Specialization / Degree"}><input style={inputStyle} value={form.educationDetail} onChange={(e) => set("educationDetail", e.target.value)} placeholder="e.g. MBA, Computer Science" /></Field>
            <Field label="Occupation"><select style={inputStyle} value={form.occupation} onChange={(e) => set("occupation", e.target.value)}>{occupations.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label={form.occupation==="Other"?"Specify other occupation":"Occupation Field / Specialty"}><input style={inputStyle} value={form.occupationDetail} onChange={(e) => set("occupationDetail", e.target.value)} placeholder="e.g. Poultry, Software, Trading" /></Field>
            <Field label="Designation / Role"><input style={inputStyle} value={form.designation} onChange={(e) => set("designation", e.target.value)} /></Field>
            <Field label="Institute / Organization"><input style={inputStyle} value={form.institutionName} onChange={(e) => set("institutionName", e.target.value)} /></Field>
            <div style={{ gridColumn: "span 2" }}><Field label="Business Name (if applicable)"><input style={inputStyle} value={form.businessName} onChange={(e) => set("businessName", e.target.value)} /></Field></div>
          </div></div>}

          {step === 3 && <div><SectionHead icon={FileText} title="Membership and Referral" subtitle="Referral is optional. It helps verification but never automatically approves or rejects an application." />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 14, marginBottom: 24 }} className="mem-grid">{tiers.map((tier) => <div key={tier.id} onClick={() => set("membershipType", tier.type)} style={{ border: `2px solid ${form.membershipType === tier.type ? GOLD : "#e5e7eb"}`, borderRadius: 10, padding: 14, cursor: "pointer", backgroundColor: form.membershipType === tier.type ? "#fff9ef" : "white" }}><strong style={{ color: GREEN, fontSize: 13 }}>{tier.name}</strong><div style={{ color: "#8a5f10", fontWeight: 800, fontSize: 17, marginTop: 5 }}>{tier.fee}{tier.currency === "USD" && tier.amount && usd ? <span style={{ display: "block", fontSize: 15, color: "#33413a", fontWeight: 400 }}>{rs(rupeesOf(tier.amount, usd.rate))} today</span> : null}</div><p style={{ color: "#444", fontSize: 14, lineHeight: 1.5 }}>{tier.description}</p>{tier.eligibility && <p style={{ color: "#444", fontSize: 14, lineHeight: 1.5 }}>Who can join: {tier.eligibility}</p>}</div>)}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 22 }} className="form-grid"><Field label="Member Category"><select style={inputStyle} value={form.membershipType} onChange={(e) => set("membershipType", e.target.value)}>{tiers.map((tier) => <option key={tier.type} value={tier.type}>{tier.name}</option>)}</select></Field><Field label="Community Cell"><select style={inputStyle} value={form.memberCell} onChange={(e) => set("memberCell", e.target.value)}><option value="male">Men's Cell</option><option value="women">Women's Cell</option></select></Field></div>
            {chosenTier?.currency === "USD" && chosenTier.amount ? <DollarFee dollars={chosenTier.amount} rate={usd} /> : null}
            <PaymentInstructions settings={settings} status={settingsStatus} onRetry={refreshSettings} />
            <div style={{ borderTop: "1px solid #eee", paddingTop: 20 }}><div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}><UserCheck size={17} color={GREEN} /><strong style={{ color: GREEN, fontSize: 14 }}>Referred by an Existing Member (Optional)</strong></div>{selectedReferrer ? <div style={{ background: "#f0f7f3", border: "1px solid #cfe2d6", borderRadius: 9, padding: 13, display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}><div><strong>{selectedReferrer.fullName}</strong><div style={{ color: "#777", fontSize: 12 }}>{selectedReferrer.memberNo} · {selectedReferrer.city}</div></div><button onClick={() => { setSelectedReferrer(null); setReferralQuery(""); }} style={{ border: 0, background: "transparent", color: "#b91c1c", cursor: "pointer", fontWeight: 700 }}>Remove</button></div> : <div style={{ position: "relative" }}><input style={inputStyle} value={referralQuery} onChange={(e) => setReferralQuery(e.target.value)} placeholder="Type member name or Registration No." />{(referralLoading || referralResults.length > 0) && <div style={{ position: "absolute", zIndex: 30, top: "100%", left: 0, right: 0, background: "white", border: "1px solid #ddd", borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,.12)", overflow: "hidden" }}>{referralLoading ? <div style={{ padding: 12, color: "#777", fontSize: 12 }}>Searching members…</div> : referralResults.map((m) => <button key={m.id} onClick={() => { setSelectedReferrer(m); setReferralResults([]); }} style={{ width: "100%", textAlign: "left", padding: "10px 12px", background: "white", border: 0, borderBottom: "1px solid #f3f3f3", cursor: "pointer" }}><strong>{m.fullName}</strong><span style={{ color: "#777", fontSize: 12 }}> · {m.memberNo} · {m.city}</span></button>)}</div>}</div>}<p style={{ color: "#888", fontSize: 11, lineHeight: 1.6, marginTop: 7 }}>If selected, the member may receive a notification and the office can verify the relationship. Referral is not compulsory.</p></div>
          </div>}

          {step === 4 && <div><SectionHead icon={Users} title="Family Information" subtitle="Private data for administration and future member services. Optional fields can be left blank." />
            <div style={{ background: "#fef9c3", border: "1px solid #fde047", borderRadius: 8, padding: "11px 14px", marginBottom: 20, color: "#854d0e", fontSize: 12, lineHeight: 1.7 }}>Caste/Biradari and religious affiliation are optional and private. They are not shown publicly and should not be used to automatically approve, reject or rank a member.</div>
            <p style={{ color: GREEN, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: ".06em" }}>Spouse and Children</p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid"><Field label="Spouse Name (if married)"><input style={inputStyle} value={family.spouseName} onChange={(e) => setFam("spouseName", e.target.value)} /></Field><Field label="Number of Children"><select style={inputStyle} value={String(children.length)} onChange={(e) => setChildrenCount(e.target.value)}>{Array.from({ length: 21 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select></Field></div>
            {children.length > 0 && <div style={{ display: "grid", gap: 10, margin: "16px 0 24px" }}>{children.map((child, i) => <div key={i} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 14, background: "#fcfcfa" }}><div style={{ color: GREEN, fontWeight: 800, fontSize: 12, marginBottom: 10 }}>Child {i + 1}</div><div style={{ display: "grid", gridTemplateColumns: "1.3fr auto 1fr 1fr", gap: 14 }} className="child-grid"><Field label="Full Name *" error={errors[`child_${i}`]}><input style={inputStyle} value={child.fullName} onChange={(e) => setChild(i, "fullName", e.target.value)} /></Field><ChildGender name={`child-gender-${i}`} value={child.gender} onChange={(v) => setChild(i, "gender", v)}/><Field label="Date of Birth"><input type="date" style={inputStyle} value={child.dob} onChange={(e) => setChild(i, "dob", e.target.value)} /></Field><Field label="Education"><select style={inputStyle} value={child.education} onChange={(e) => setChild(i, "education", e.target.value)}>{childEducationLevels.map((x) => <option key={x}>{x}</option>)}</select></Field></div></div>)}</div>}
            <p style={{ color: GREEN, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: ".06em", marginTop: 24 }}>Family / Biradari</p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid"><Field label="Araian Family Branch / Biradari"><input style={inputStyle} value={family.familyBranch} onChange={(e) => setFam("familyBranch", e.target.value)} placeholder="Type if known" /></Field><Field label="Caste / Biradari (Optional)" hint="Choose a suggestion or type your own if it is not listed."><input list="caste-options" style={inputStyle} value={family.caste} onChange={(e) => setFam("caste", e.target.value)} /><datalist id="caste-options">{casteBiradariSuggestions.map((x) => <option key={x} value={x} />)}</datalist></Field><Field label="Religious Affiliation / Maslak (Optional)" hint="Private. You may also choose Prefer not to say."><input list="sect-options" style={inputStyle} value={family.religiousSect} onChange={(e) => setFam("religiousSect", e.target.value)} /><datalist id="sect-options">{religiousSectSuggestions.map((x) => <option key={x} value={x} />)}</datalist></Field><Field label="Family City / Area"><input style={inputStyle} value={family.familyCity} onChange={(e) => setFam("familyCity", e.target.value)} /></Field><Field label="Family Contact Person"><input style={inputStyle} value={family.familyContactName} onChange={(e) => setFam("familyContactName", e.target.value)} /></Field><Field label="Family Contact Number"><input type="tel" style={inputStyle} value={family.familyContactNumber} onChange={(e) => setFam("familyContactNumber", e.target.value)} /></Field></div>
            <p style={{ color: GREEN, fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: ".06em", marginTop: 24 }}>Emergency Contact</p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="form-grid"><Field label="Emergency Contact Name"><input style={inputStyle} value={family.emergencyContactName} onChange={(e) => setFam("emergencyContactName", e.target.value)} /></Field><Field label="Emergency Contact Number"><input type="tel" style={inputStyle} value={family.emergencyContactNumber} onChange={(e) => setFam("emergencyContactNumber", e.target.value)} /></Field><Field label="Relationship"><select style={inputStyle} value={family.emergencyRelationship} onChange={(e) => setFam("emergencyRelationship", e.target.value)}><option value="">Select relationship…</option>{relationships.map((x) => <option key={x}>{x}</option>)}</select></Field></div>
          </div>}

          {step === 5 && <div><SectionHead icon={Upload} title="Documents and Payment Proof" subtitle="Pay the fee into one of the accounts below and add a photo of the receipt. The office checks it." />
            {chosenTier?.currency === "USD" && chosenTier.amount ? <DollarFee dollars={chosenTier.amount} rate={usd} /> : null}
            <PaymentInstructions settings={settings} status={settingsStatus} onRetry={refreshSettings} selectedMethod={form.paymentMethod} onSelectMethod={(method) => set("paymentMethod", method)} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }} className="doc-grid">{[

{ key: "photoUrl", label: "Profile Photograph *" },
{ key: "cnicFrontUrl", label: "CNIC Front *" },
{ key: "cnicBackUrl", label: "CNIC Back *" },
{ key: "paymentProofUrl", label: "Payment Proof *" }
            ].map(({ key, label }) => <div key={key}><label style={labelStyle}>{label}</label><label style={{ display: "block", border: `2px dashed ${form[key as keyof typeof form] ? GOLD : "#d9d9d9"}`, borderRadius: 10, padding: 12, textAlign: "center", cursor: "pointer", background: "#fafaf8" }}>{form[key as keyof typeof form] ? <div style={{ color: GREEN, fontSize: 12, fontWeight: 800, padding: 24 }}>✓ Uploaded</div> : <div style={{ padding: 16 }}><Upload size={22} color="#aaa" /><div style={{ color: "#999", fontSize: 11, marginTop: 5 }}>Click to upload</div></div>}<input type="file" accept={key === "photoUrl" ? "image/jpeg,image/png,image/webp" : "image/*,.pdf"} style={{ display: "none" }} onChange={handleFile(key as keyof typeof form)} /></label>{errors[key] && <p style={{ color: "#dc2626", fontSize: 11 }}>{errors[key]}</p>}</div>)}</div><div style={{ marginTop: 22 }}><MultiImageUpload label="Additional Photos / Certificates / Relevant Documents (Optional)" images={form.additionalPhotos} onChange={(imgs) => set("additionalPhotos", imgs)} /></div><div style={{ background: "#f0f7f3", borderRadius: 10, padding: "13px 16px", marginTop: 20, color: "#555", fontSize: 12, lineHeight: 1.7 }}>By submitting, I confirm that the information is accurate. Payment proof will first enter the Finance Verification Queue. It will not count as paid and will not affect the accounting ledger until an authorized finance reviewer approves it.</div></div>}

          {step === steps.length - 1 && <HeardAbout/>}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 30, paddingTop: 22, borderTop: "1px solid #f0f0f0", alignItems: "center" }}><div>{step > 0 && <button onClick={back} style={{ background: "#f5f5f5", border: 0, borderRadius: 8, padding: "10px 22px", fontWeight: 700, cursor: "pointer" }}>← Back</button>}</div><div style={{ display: "flex", gap: 12, alignItems: "center" }}><span style={{ color: "#aaa", fontSize: 12 }}>Step {step + 1} of {steps.length}</span>{step < steps.length - 1 ? <button onClick={next} style={{ background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 26px", fontWeight: 800, cursor: "pointer" }}>Next →</button> : <button onClick={submit} disabled={loading||saveInFlight} style={{ background: loading ? "#e5e7eb" : GOLD, color: loading ? "#999" : "#1a1a1a", border: 0, borderRadius: 8, padding: "10px 26px", fontWeight: 800, cursor: loading ? "wait" : "pointer" }}>{loading ? "Submitting..." : "Submit Application"}</button>}</div></div>
        </div>
        <p style={{ textAlign: "center", color: "#888", fontSize: 14, marginTop: 20 }}>Already registered? <Link to="/member/login" style={{ color: GREEN, fontWeight: 700 }}>Login here</Link></p>
      </section>
      <style>{`@media(max-width:700px){.form-grid,.mem-grid,.doc-grid,.child-grid{grid-template-columns:1fr!important}.form-grid>[style*="span 2"]{grid-column:span 1!important}}`}</style>
    </div>
  );
}
