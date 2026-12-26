import { AlreadySent } from "../components/shop/ListingEdit";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { HeardAbout } from "../components/HeardAbout";
import {OtherChoice, unresolvedOther} from "../components/ui/OtherChoice";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, Briefcase, CheckCircle, ChevronDown, DollarSign, FileCheck2, Save, Upload } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { LogoCheck } from "../components/BusinessLogo";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { useBusinessCategories, createBusiness, useSponsorshipPackages } from "../lib/businessStore";
import { fetchSiteSettings } from "../lib/settingsStore";
import { useSiteSettings } from "../lib/useSiteSettings";
import { MemberPriceNote, openPackages, PackageCards } from "../components/PackageCards";
import { PaymentInstructions } from "../components/PaymentInstructions";
import { uploadFile } from "../lib/upload";
import { apiClient } from "../lib/apiClient";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";
const DRAFT_KEY = "araian_business_draft_v2";
const RECENT_KEY = "araian_business_submissions";
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "11px 12px", border: "1px solid #d8e1da", borderRadius: 10, fontSize: 15, minHeight:44, background: "white" };
const label: React.CSSProperties = { display: "block", color: GREEN, fontSize: 14, fontWeight: 800, marginBottom: 6 };

const blankForm = () => ({
  businessName: "",
  ownerName: "",
  category: "",
  city: "",
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  website: "",
  socialLinks: "",
  logoUrl: "", iconUrl: "",
  description: "",
  establishedYear: "",
  history: "",
  productsServices: "",
  discountOffer: "",
  sponsorshipPackage: "basic",
  paymentMethod: "",
  paymentProofUrl: "",
  additionalPhotos: [] as string[],
});

type FormState = ReturnType<typeof blankForm>;
type SubmissionReceipt = { id: string; reference: string; businessName: string; packageName: string; createdAt: string; free?: boolean };

function readLocalDraft(): FormState | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.data ? { ...blankForm(), ...parsed.data } : null;
  } catch { return null; }
}

function completionFor(form: FormState, free = false) {
  const required = [form.businessName, form.ownerName, form.category, form.city, form.address, form.phone, form.description, ...(free ? [] : [form.paymentProofUrl])];
  return Math.round((required.filter((v) => String(v || "").trim()).length / required.length) * 100);
}

function apiErrorText(error: any, fallback: string) {
  const details = error?.details && typeof error.details === "object"
    ? Object.entries(error.details).flatMap(([name, messages]: any) => (messages || []).map((message: string) => `${name}: ${message}`)).join(" · ")
    : "";
  return details || error?.message || fallback;
}

export function BusinessSubmitVerifiedPage() {
  const categoryList = useBusinessCategories();
  const packages = useSponsorshipPackages();
  const { settings, status: settingsStatus, refresh: refreshSettings } = useSiteSettings();
  const memberToken = typeof window !== "undefined" ? localStorage.getItem("araian_member_token") : null;
  const [form, setForm] = useState<FormState>(() => memberToken ? blankForm() : readLocalDraft() || blankForm());
  const [ready, setReady] = useState(false);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Restoring saved form…");
  const [loadError,setLoadError]=useState(false);
  const [loadRetry,setLoadRetry]=useState(0);
  const [saveRetry,setSaveRetry]=useState(0);
  const [saveInFlight,setSaveInFlight]=useState(false);
  const [saveError,setSaveError]=useState(false);
  const [receiptSyncWarning,setReceiptSyncWarning]=useState(false);
  const saveBusy=useRef(false),savePaused=useRef(false),submitting=useRef(false),savedSnapshot=useRef("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // The server decides who gets the member price; the form shows its answer.
  const [member, setMember] = useState<boolean | null>(null);
  useEffect(() => { let live = true; apiClient<{ member: boolean }>("/businesses/price-group", { cache: "no-store" }).then((r) => { if (live) setMember(r.member); }).catch(() => { if (live) setMember(false); }); return () => { live = false; }; }, [memberToken]);
  const open = openPackages(packages), chosen = packages[form.sponsorshipPackage], fee = member === null || !chosen?.active ? 0 : member ? chosen.memberAmount : chosen.amount;
  // Only a package that is known to be free needs no slip; the server checks it again.
  const free = member !== null && Boolean(chosen?.active) && fee === 0;
  // A saved form can hold a package that has been closed since.
  useEffect(() => { if (ready && open.length && !open.some((p) => p.key === form.sponsorshipPackage)) setForm((old) => ({ ...old, sponsorshipPackage: open[0].key })); }, [ready, open.map((p) => p.key).join(), form.sponsorshipPackage]); // eslint-disable-line react-hooks/exhaustive-deps
  const completion = useMemo(() => completionFor(form, free), [form, free]);

  useEffect(() => {
    let active=true;setReady(false);setLoadError(false);setDraftStatus("Restoring saved form…");
    async function restore(){
      try{
        const draft=memberToken?await apiClient<any>("/forms/business",{cache:"no-store"}):null;
        if(!active)return;
        if(memberToken)setForm({...blankForm(),...(draft?.data||{})});
        if(memberToken&&!draft?.data)setForm(old=>({...old,email:localStorage.getItem("araian_verified_email")||""}));
        const settings=await fetchSiteSettings().catch(()=>null);
        if(!active)return;
        if(settings)setForm(old=>old.paymentMethod||!settings.paymentMethods?.length?old:{...old,paymentMethod:settings.paymentMethods[0].bankName});
        setDraftStatus(memberToken?(draft?.data?"Account draft restored":"New account draft"):"Browser draft ready");setReady(true);
      }catch{if(active){setLoadError(true);setDraftStatus("Account draft could not be loaded. No changes saved.");}}
    }
    void restore();return()=>{active=false;};
  },[memberToken,loadRetry]);

  useEffect(() => {
    if (!ready || receipt || loading || submitting.current || saveBusy.current || savePaused.current) return;
    const payload=JSON.stringify({data:form,currentStep:completion<55?1:completion<100?2:3,completion,status:"incomplete",paymentStatus:free||form.paymentProofUrl?"submitted":"pending"});
    if(payload===savedSnapshot.current)return;
    setDraftStatus("Saving draft...");
    const timer=window.setTimeout(async()=>{
      if(saveBusy.current||savePaused.current||submitting.current)return;
      saveBusy.current=true;setSaveInFlight(true);
      try {
        if(memberToken){
          if(localStorage.getItem("araian_member_token")!==memberToken)throw Error("Account changed. Reload.");
          await apiClient("/forms/business",{method:"PUT",body:payload});
          setDraftStatus("Draft saved to member account");
        }else{
          localStorage.setItem(DRAFT_KEY,JSON.stringify({data:form,savedAt:new Date().toISOString()}));
          setDraftStatus("Draft saved on this browser");
        }
        savedSnapshot.current=payload;setSaveError(false);
      }catch{
        savePaused.current=true;setSaveError(true);setDraftStatus("Draft save not confirmed. Check connection or browser storage.");
      }finally{saveBusy.current=false;setSaveInFlight(false);}
    },700);
    return ()=>window.clearTimeout(timer);
  },[form,ready,receipt,completion,memberToken,loading,saveInFlight,saveRetry]);

  const set = (key: keyof FormState, value: any) => {
    setForm((old) => {
      if (key === "phone") {
        const nextPhone = String(value);
        const shouldMirror = !old.whatsapp || old.whatsapp === old.phone;
        return { ...old, phone: nextPhone, whatsapp: shouldMirror ? nextPhone : old.whatsapp };
      }
      return { ...old, [key]: value };
    });
    setErrors((old) => ({ ...old, [key]: "" }));
  };

  const upload = (key: "logoUrl" | "iconUrl" | "paymentProofUrl") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setErrors((old) => ({ ...old, [key]: "" }));
    try {
      set(key, await uploadFile(file, key === "paymentProofUrl" ? "business-payment-proof" : "business-logo"));
    } catch (error: any) {
      setErrors((old) => ({ ...old, [key]: apiErrorText(error, "Upload failed.") }));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.businessName.trim()) next.businessName = "Business name is required.";
    if (!form.ownerName.trim()) next.ownerName = "Contact person is required.";
    if (!form.category.trim()||unresolvedOther(form.category)) next.category = "Select a category or specify Other.";
    if (!form.city.trim()) next.city = "City is required.";
    if (!form.address.trim()) next.address = "Business address is required.";
    if (!form.phone.trim()) next.phone = "Phone is required.";
    if (!form.description.trim()) next.description = "A short business description is required.";
    if (!free && !form.paymentProofUrl) next.paymentProofUrl = "Please upload the payment slip / receipt.";
    setErrors(next);
    if (Object.keys(next).length) {
      window.setTimeout(() => document.querySelector('[data-form-error="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
      return false;
    }
    return true;
  };

  // Signing in keeps what is already written: it moves to the account, unless the account has a saved form of its own.
  const signedIn = async (session: { user: { email: string } }) => {
    try { const own = await apiClient<any>("/forms/business", { cache: "no-store" }); if (!own?.data) await apiClient("/forms/business", { method: "PUT", body: JSON.stringify({ data: { ...form, email: form.email || session.user.email }, currentStep: 1, completion, status: "incomplete", paymentStatus: form.paymentProofUrl ? "submitted" : "pending" }) }); } catch { /* the browser copy stays */ }
    window.location.reload();
  };

  const clearDraft = () => {
    if (!window.confirm(memberToken?"Clear this account draft? The next auto-save will replace its contents.":"Clear the saved business draft on this browser?")) return;
    if(!memberToken)localStorage.removeItem(DRAFT_KEY);
    setForm(blankForm());
    setErrors({});
    savePaused.current=false;setSaveError(false);setSaveRetry(n=>n+1);setDraftStatus("New form");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || loading || uploading || saveBusy.current || submitting.current || !validate()) return;
    submitting.current=true;setLoading(true);setErrors({});
    try {
      const created = await createBusiness({
        ...form,
        establishedYear: Number(form.establishedYear) || null,
        paymentSenderName: form.ownerName.trim(),
        paymentReference: "",
      } as any);
      const reference = `BUS-${String(created.id).slice(0, 8).toUpperCase()}`;
      const nextReceipt = {
        id: created.id,
        reference,
        businessName: created.businessName,
        packageName: packages[created.sponsorshipPackage]?.name || "Business Listing",
        free: created.paymentStatus === "not_required",
        createdAt: created.createdAt || new Date().toISOString(),
      };
      setReceipt(nextReceipt);
      if(!memberToken)localStorage.removeItem(DRAFT_KEY);
      try {
        const existing = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
        localStorage.setItem(RECENT_KEY, JSON.stringify([nextReceipt, ...existing.filter((x: any) => x?.id !== created.id)].slice(0, 20)));
      } catch {}
      if (memberToken) {
        await apiClient("/forms/business", {
          method: "PUT",
          body: JSON.stringify({ data: { ...form, submittedBusinessId: created.id, submissionReference: reference }, currentStep: 3, completion: 100, status: "submitted", paymentStatus: "submitted" }),
        }).catch(() => setReceiptSyncWarning(true));
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error: any) {
      setErrors({ form: apiErrorText(error, "Business submission failed. Please check the highlighted information and try again.") });
      window.scrollTo({ top: 260, behavior: "smooth" });
    } finally { submitting.current=false;setLoading(false); }
  };

  if (receipt) {
    return (
      <div>
        <PageHeader title="Submission Received" breadcrumb={["Home", "Business Directory", "Register"]}/>
        <section style={{ maxWidth: 650, margin: "58px auto", padding: "0 22px" }}>
          <div style={{ background: "white", border: "1px solid #e8e3da", borderRadius: 16, padding: 30, boxShadow: "0 8px 30px rgba(0,0,0,.06)", textAlign: "center" }}>
            <CheckCircle size={52} color={GREEN}/>
            <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", marginBottom: 7 }}>Business Profile Submitted</h2>{receiptSyncWarning&&<p role="alert" style={{color:"#9a3412"}}>Your business was submitted, but the account draft record could not be updated. Keep this reference and contact the office; do not submit again.</p>}
            <p style={{ color: "#555", lineHeight: 1.75, marginTop: 0 }}>{receipt.free ? "Your profile is saved and sent to the office. Your package is free, so there is nothing to pay." : "Your profile and payment slip are saved and sent to the office."}</p>
            <div style={{ background: "#f8f5ef", borderRadius: 12, padding: 18, margin: "20px 0", textAlign: "left" }}>
              <ReceiptRow title="Submission Reference" value={receipt.reference}/>
              <ReceiptRow title="Business" value={receipt.businessName}/>
              <ReceiptRow title="Package" value={receipt.packageName}/>
              <ReceiptRow title="Listing Status" value="Pending Review"/>
              <ReceiptRow title="Payment Status" value={receipt.free ? "Free, nothing to pay" : "Receipt Submitted"}/>
            </div>
            <p style={{ fontSize: 12, color: "#777", lineHeight: 1.6 }}>Keep the reference above for your record. A copy of this submission reference is also saved on this browser. Logged-in members also retain the submitted draft in their account.</p>
            <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
              <button type="button" onClick={() => window.print()} style={secondaryButton}><Save size={14}/> Print / Save Record</button>
              <Link to="/business" style={button}>Back to Directory</Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if(!ready)return <div><PageHeader title="Register Business"/><section className="aea-form-shell" style={{maxWidth:680,margin:"32px auto",padding:24}}><p role="status">{draftStatus}</p>{loadError&&<button type="button" className="aea-retry" onClick={()=>setLoadRetry(n=>n+1)}>Retry loading</button>}</section></div>;
  return (
    <div className="aea-form-page">
      <PageHeader title="Register Business" subtitle="Fill it once. You can change it later in My business" breadcrumb={["Home", "Business Directory", "Register"]}/>
      <section style={{ maxWidth: 900, margin: "0 auto", padding: "34px 22px 70px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
          <Link to="/business" style={{ display: "inline-flex", gap: 6, alignItems: "center", color: GREEN, textDecoration: "none", fontWeight: 800 }}><ArrowLeft size={15}/>Back to Directory</Link>
          <div className="aea-save-status" role="status"><Save size={16}/>{draftStatus}{saveError&&<button type="button" className="aea-retry" onClick={()=>{savePaused.current=false;setSaveRetry(n=>n+1);}}>Retry save</button>}<button type="button" disabled={saveInFlight||loading} onClick={clearDraft} style={{ border: 0, background: "transparent", color: "#9b2c2c", cursor: "pointer", fontWeight: 800, fontSize: 11 }}>Clear</button></div>
        </div>

        <div style={{ background: "#f0f7f3", border: "1px solid #d9e9df", borderRadius: 12, padding: 14, marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}><strong style={{ color: GREEN, fontSize: 12 }}>Form progress</strong><span style={{ color: GREEN, fontWeight: 800, fontSize: 12 }}>{completion}%</span></div>
          <div style={{ height: 6, background: "#dce8e0", borderRadius: 10, marginTop: 8, overflow: "hidden" }}><div style={{ width: `${completion}%`, height: "100%", background: GREEN, transition: "width .2s ease" }}/></div>
        </div>

        <AlreadySent/>
        {!memberToken && <details style={{ background: "white", border: "1px solid #d9e9df", borderRadius: 12, padding: "0 18px", marginBottom: 18 }}><summary style={{ color: GREEN, fontWeight: 700, fontSize: 16, cursor: "pointer", padding: "14px 0", lineHeight: 1.5 }}>Sign in first (optional): members get the member price</summary><div style={{ maxWidth: 420, padding: "6px 0 20px" }}><PasswordlessSignIn onAuthenticated={(session) => void signedIn(session)} /></div></details>}

        <form onSubmit={submit} style={{ background: "white", border: "1px solid #e8e3da", borderRadius: 15, padding: "clamp(16px,4vw,26px)", boxShadow: "0 5px 24px rgba(0,0,0,.05)" }}>
          {errors.form && <div style={{ background: "#fee2e2", color: "#b91c1c", padding: 12, borderRadius: 8, marginBottom: 16, lineHeight: 1.6 }}>{errors.form}</div>}
          {Object.keys(errors).filter((k) => k !== "form").length > 0 && <div style={{ background: "#fff7ed", color: "#9a3412", padding: 11, borderRadius: 8, marginBottom: 14, fontWeight: 700, fontSize: 12 }}>Please complete the highlighted fields. Optional fields can be skipped.</div>}

          <StepHeading step="1" icon={<Briefcase size={17}/>} title="Business Details" subtitle="Only the essential information needed for your public listing."/>
          <div className="form-grid" style={grid}>
            <Field title="Business Name *" error={errors.businessName}><input autoComplete="organization" style={errorInput(errors.businessName)} value={form.businessName} onChange={(e) => set("businessName", e.target.value)}/></Field>
            <Field title="Contact Person *" error={errors.ownerName}><input autoComplete="name" style={errorInput(errors.ownerName)} value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)}/></Field>
            <Field title="Category *" error={errors.category}><OtherChoice label="Business category" value={form.category} options={categoryList} onChange={v=>set("category",v)} maxLength={100}/></Field>
            <Field title="City *" error={errors.city}><input autoComplete="address-level2" style={errorInput(errors.city)} value={form.city} onChange={(e) => set("city", e.target.value)}/></Field>
            <Field title="Phone *" error={errors.phone}><input inputMode="tel" autoComplete="tel" style={errorInput(errors.phone)} value={form.phone} onChange={(e) => set("phone", e.target.value)}/></Field>
            <Field title="Email (optional)"><input type="email" autoComplete="email" style={input} value={form.email} onChange={(e) => set("email", e.target.value)}/></Field>
            <div style={{ gridColumn: "span 2" }}><Field title="Business Address *" error={errors.address}><input autoComplete="street-address" style={errorInput(errors.address)} value={form.address} onChange={(e) => set("address", e.target.value)}/></Field></div>
            <div style={{ gridColumn: "span 2" }}><Field title="Short Business Description *" error={errors.description}><textarea rows={3} maxLength={2000} style={{ ...errorInput(errors.description), resize: "vertical" }} placeholder="What does your business do?" value={form.description} onChange={(e) => set("description", e.target.value)}/></Field></div>
          </div>

          <StepHeading step="2" title="Choose Listing Package" subtitle="Select the package you want published in the directory."/>
          <PackageCards member={member ?? undefined} value={form.sponsorshipPackage} choose={(key) => set("sponsorshipPackage", key)} />
          {member === false && <MemberPriceNote />}
          {fee > 0 && <p role="status" style={{ margin: "14px 0 0", fontSize: 16, color: GREEN, fontWeight: 700 }}>Please pay Rs. {fee.toLocaleString("en-US")} for {packages[form.sponsorshipPackage]?.name}, {member ? "member price" : "non-member price"}.</p>}
          {free ? <p role="status" style={{ margin: "14px 0 0", padding: "14px 16px", borderRadius: 10, background: "#dcfce7", color: "#14532d", fontSize: 17, fontWeight: 700 }}>{chosen?.name} is free for you. There is nothing to pay. · آپ کے لیے مفت ہے، کوئی ادائیگی نہیں۔</p> : <>
          <StepHeading step="3" icon={<DollarSign size={17}/>} title="Payment Details & Proof" subtitle="Deposit the listing fee, select the account used and upload your receipt."/>
          <PaymentInstructions settings={settings} status={settingsStatus} onRetry={refreshSettings} selectedMethod={form.paymentMethod} onSelectMethod={(method) => set("paymentMethod", method)} />
          <div style={{ maxWidth: 430 }}><UploadBox title="Payment Slip / Receipt *" value={form.paymentProofUrl} loading={uploading} accept="image/*,.pdf,application/pdf" onChange={upload("paymentProofUrl")} error={errors.paymentProofUrl}/></div></>}

          <details style={{ marginTop: 22, border: "1px solid #e5e7eb", borderRadius: 10, padding: "0 14px" }}>
            <summary style={{ padding: "13px 0", cursor: "pointer", color: GREEN, fontWeight: 800, fontSize: 13, display: "flex", alignItems: "center", gap: 7 }}><ChevronDown size={15}/>Add more business details (optional)</summary>
            <p style={{ margin: "0 0 13px", color: "#777", fontSize: 11, lineHeight: 1.6 }}>These fields improve your directory profile but are not required to submit.</p>
            <div className="form-grid" style={grid}>
              <Field title="WhatsApp"><input inputMode="tel" style={input} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)}/></Field>
              <Field title="Website"><input type="url" placeholder="https://example.com" style={input} value={form.website} onChange={(e) => set("website", e.target.value)}/></Field>
<Field title="Established (year)"><input inputMode="numeric" maxLength={4} style={input} value={form.establishedYear} onChange={(e) => set("establishedYear", e.target.value.replace(/\D/g, ""))}/></Field><div style={{ gridColumn: "span 2" }}><Field title="History of the business"><textarea rows={4} maxLength={4000} style={{ ...input, resize: "vertical" }} placeholder="How it started and how it grew" value={form.history} onChange={(e) => set("history", e.target.value)}/></Field></div>              <div style={{ gridColumn: "span 2" }}><Field title="Products / Services"><textarea rows={2} style={{ ...input, resize: "vertical" }} value={form.productsServices} onChange={(e) => set("productsServices", e.target.value)}/></Field></div>
              <div style={{ gridColumn: "span 2" }}><Field title="Discount / Offer for Anjuman Members"><input style={input} value={form.discountOffer} onChange={(e) => set("discountOffer", e.target.value)}/></Field></div>
              <div style={{ gridColumn: "span 2" }}><Field title="Social Links"><input placeholder="Facebook, Instagram, LinkedIn or other profile links" style={input} value={form.socialLinks} onChange={(e) => set("socialLinks", e.target.value)}/></Field></div>
              <UploadBox title="Business Logo" value={form.logoUrl} loading={uploading} accept="image/*" onChange={upload("logoUrl")} previewImage/>
              <UploadBox title="Round icon (optional)" value={form.iconUrl} loading={uploading} accept="image/*" onChange={upload("iconUrl")} previewImage/>
              <LogoCheck name={form.businessName} logo={form.logoUrl} icon={form.iconUrl}/>
            </div>
            <div style={{ marginBottom: 16 }}><MultiImageUpload label="Business Photos / Supporting Documents" images={form.additionalPhotos} onChange={(images) => set("additionalPhotos", images)}/></div>
          </details>

          <HeardAbout/>
          <div style={{ background: "#f0f7f3", padding: 12, borderRadius: 8, color: "#526159", fontSize: 12, lineHeight: 1.65, marginTop: 18 }}><strong>What happens next:</strong> the office checks your business{free ? "" : " and your payment"}. Then it shows on the website.</div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}><button type="submit" disabled={loading || uploading || saveInFlight} style={{ ...button, border: 0, cursor: "pointer", opacity: loading || uploading ? 0.6 : 1 }}>{loading ? "Submitting..." : "Submit Business for Review"}</button></div>
        </form>
        <style>{`@media(max-width:700px){.form-grid,.packages,.pay-methods{grid-template-columns:1fr!important}.form-grid>[style*="span 2"]{grid-column:span 1!important}input,select,textarea{font-size:16px!important}}@media print{header,nav,footer,.no-print{display:none!important}body{background:white!important}}`}</style>
      </section>
    </div>
  );
}

function Field({ title, error, children }: { title: string; error?: string; children: React.ReactNode }) {
  return <div data-form-error={error ? "true" : undefined}><label style={label}>{title}</label>{children}{error && <div style={{ color: "#b91c1c", fontSize: 11, marginTop: 4 }}>{error}</div>}</div>;
}

function StepHeading({ step, title, subtitle, icon }: { step: string; title: string; subtitle: string; icon?: React.ReactNode }) {
  return <div style={{ borderBottom: "1px solid #eee", paddingBottom: 9, margin: "24px 0 14px" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ width: 24, height: 24, display: "grid", placeItems: "center", borderRadius: "50%", background: GREEN, color: "white", fontWeight: 800, fontSize: 11 }}>{step}</span>{icon}<h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 18, margin: 0 }}>{title}</h3></div><p style={{ margin: "5px 0 0 32px", color: "#777", fontSize: 11, lineHeight: 1.5 }}>{subtitle}</p></div>;
}

function UploadBox({ title, value, loading, accept, onChange, error, previewImage = false }: { title: string; value: string; loading: boolean; accept: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; error?: string; previewImage?: boolean }) {
  return <div data-form-error={error ? "true" : undefined}><label style={label}>{title}</label><label style={{ minHeight: 108, border: `2px dashed ${error ? "#b91c1c" : value ? GOLD : "#ccd8cf"}`, borderRadius: 9, display: "grid", placeItems: "center", padding: 10, cursor: "pointer", background: value ? "#fff9ef" : "#fafbf9", textAlign: "center" }}>{loading ? <span>Uploading...</span> : value ? (previewImage ? <img src={value} alt="Business logo preview" style={{ maxWidth: "100%", maxHeight: 90, objectFit: "contain" }}/> : <div style={{ color: GREEN, fontWeight: 800 }}><FileCheck2 size={22}/><div>File uploaded</div><small style={{ color: "#777", fontWeight: 400 }}>Click to replace</small></div>) : <div><Upload size={21} color="#999"/><div style={{ fontSize: 11, color: "#888" }}>Click to upload image or PDF</div></div>}<input type="file" accept={accept} style={{ display: "none" }} onChange={onChange}/></label>{error && <div style={{ color: "#b91c1c", fontSize: 11, marginTop: 4 }}>{error}</div>}</div>;
}

function ReceiptRow({ title, value }: { title: string; value: string }) {
  return <div style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "7px 0", borderBottom: "1px solid #ebe7df" }}><span style={{ color: "#777", fontSize: 12 }}>{title}</span><strong style={{ color: "#26382d", fontSize: 12, textAlign: "right" }}>{value}</strong></div>;
}

function errorInput(error?: string): React.CSSProperties {
  return error ? { ...input, border: "1px solid #b91c1c", boxShadow: "0 0 0 2px rgba(185,28,28,.08)" } : input;
}

const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12, marginBottom: 12 };
const button: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, background: GREEN, color: "white", padding: "11px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 800, fontSize: 13 };
const secondaryButton: React.CSSProperties = { ...button, background: "white", color: GREEN, border: "1px solid #cad8cf", cursor: "pointer" };
