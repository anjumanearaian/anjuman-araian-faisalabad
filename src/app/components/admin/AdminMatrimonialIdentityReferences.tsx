import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAdmin } from "../../context/AdminContext";
import { fetchAllMatrimonials, MatrimonialProfile, MatrimonialReference, syncMatrimonialProfileLifecycle } from "../../lib/matrimonialStore";

const GREEN = "#1a4d2e";
const blankRef = (): MatrimonialReference => ({ name: "", profession: "", phone: "", city: "", address: "" });
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const phoneOk = (value: string) => value.replace(/\D/g, "").length >= 10;

function completeReference(r: MatrimonialReference) {
  return Boolean(r.name.trim() && phoneOk(r.phone));
}

const emptyReference = (r: MatrimonialReference) => ![r.name, r.profession, r.phone, r.city, r.address].some(v => String(v || "").trim());

// The office may leave email and references empty. A half-filled reference is the only thing that stops a save.
export function AdminMatrimonialIdentityReferences() {
  const { isAdmin, role } = useAdmin();
  const allowed = ["admin", "super_admin", "welfare_manager", "matrimonial_manager"].includes(String(role || ""));
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [email, setEmail] = useState("");
  const [references, setReferences] = useState<MatrimonialReference[]>([blankRef(), blankRef()]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const loadedPath = useRef("");
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
  const active = isAdmin && allowed && (currentPath === "/admin/matrimonial/new" || /^\/admin\/matrimonial\/edit\/[^/]+$/.test(currentPath));
  const valid = useMemo(() => (!email.trim() || validEmail(email)) && (references.every(emptyReference) || (references.length >= 2 && references.every(completeReference))), [email, references]);

  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const attach = () => {
      const form = document.querySelector<HTMLFormElement>("form");
      if (!form) return false;
      let node = document.getElementById("admin-matrimonial-email-references");
      if (!node) {
        node = document.createElement("div");
        node.id = "admin-matrimonial-email-references";
        form.insertBefore(node, form.lastElementChild);
      }
      setHost(node);
      return true;
    };
    if (attach()) return;
    const observer = new MutationObserver(() => { if (attach()) observer.disconnect(); });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [active, currentPath]);

  useEffect(() => {
    if (!active || loadedPath.current === currentPath) return;
    loadedPath.current = currentPath;
    setMessage(""); setError("");
    const match = currentPath.match(/^\/admin\/matrimonial\/edit\/([^/]+)$/);
    if (!match) { setEmail(""); setReferences([blankRef(), blankRef()]); return; }
    (async () => {
      try {
        const all = await fetchAllMatrimonials(1, 100);
        const profile = all.data.find((p) => p.id === match[1]);
        if (!profile) return;
        setEmail(profile.email || "");
        const saved = Array.isArray(profile.profileData?.references) ? profile.profileData!.references as MatrimonialReference[] : [];
        setReferences(saved.length >= 2 ? saved.map((r) => ({ ...blankRef(), ...r })) : [blankRef(), blankRef()]);
      } catch {}
    })();
  }, [active, currentPath]);

  useEffect(() => {
    if (!active) return;
    const form = document.querySelector<HTMLFormElement>("form");
    if (!form) return;
    const guard = (event: Event) => {
      if (valid) { setError(""); return; }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (email.trim() && !validEmail(email)) setError("Please correct the email, or leave it empty. · ای میل درست کریں یا خالی چھوڑ دیں۔");
      else setError("Write a name and mobile number for both references, or leave them all empty. · دونوں حوالہ جات کا نام اور موبائل نمبر لکھیں، یا سب خالی چھوڑ دیں۔");
      document.getElementById("admin-matrimonial-email-references")?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    form.addEventListener("submit", guard, true);
    return () => form.removeEventListener("submit", guard, true);
  }, [active, email, references, valid]);

  useEffect(() => {
    if (!active) return;
    const saved = async (event: Event) => {
      const detail = (event as CustomEvent<{ profile: MatrimonialProfile; source: string }>).detail;
      if (!detail?.profile?.id || detail.source !== "admin") return;
      const given = references.every(emptyReference) ? [] : references;
      if (!email.trim() && !given.length) return;
      setSyncing(true); setError(""); setMessage("Saving email and references…");
      try {
        const result = await syncMatrimonialProfileLifecycle(detail.profile.id, email.trim().toLowerCase(), given, true);
        if (result.references.length >= 2) setReferences(result.references.map((r) => ({ ...blankRef(), ...r })));
        
        const mail = result.email.sent ? "Private profile update notification sent to verified linked account." : `Profile saved; email not sent (${result.email.reason || "mail service unavailable"}).`;
        const matches = result.matching.notifications ? ` ${result.matching.notifications} compatibility notification email(s) sent.` : "";
        setMessage(`${mail} ${result.references.length} reference(s) saved.${matches}`);
      } catch (e: any) {
        setError(e?.message || "Email and references could not be saved. Please try again.");
      } finally { setSyncing(false); window.dispatchEvent(new CustomEvent("araian-matrimonial-synced", { detail: { id: detail.profile.id } })); }
    };
    window.addEventListener("araian-matrimonial-profile-saved", saved as EventListener);
    return () => window.removeEventListener("araian-matrimonial-profile-saved", saved as EventListener);
  }, [active, email, references]);

  if (!active || !host) return null;

  const update = (index: number, key: keyof MatrimonialReference, value: string) => setReferences((old) => old.map((r, i) => i === index ? { ...r, [key]: value, isMember: undefined, memberNo: undefined, memberName: undefined } : r));
  const add = () => { if (references.length < 8) setReferences((old) => [...old, blankRef()]); };
  const remove = (index: number) => { if (references.length > 2) setReferences((old) => old.filter((_, i) => i !== index)); };

  return createPortal(
    <section style={{ marginTop: 22, border: "1px solid #b9cfc1", borderRadius: 12, background: "#fbfdfb", padding: 17 }}>
      <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>Email and two references · ای میل اور حوالہ جات</h3>
      <p lang="ur" dir="rtl" style={{ margin: "6px 0 0", fontSize: 18, lineHeight: 1.9, color: "#2f3d35" }}>فائل ان کے بغیر محفوظ ہو جائے گی، مگر منظوری سے پہلے دو حوالہ جات چاہییں۔ نام اور موبائل نمبر کافی ہے۔ دفتر کو ان کی جانچ نہیں کرنی۔</p>
      {error && <div role="alert" style={{ marginTop: 12, padding: 12, borderRadius: 8, background: "#fee2e2", color: "#8f1d12", fontSize: 16 }}>{error}</div>}
      {message && <div role="status" style={{ marginTop: 12, padding: 12, borderRadius: 8, background: "#eef6ff", color: "#26506b", fontSize: 16 }}>{syncing ? "Please wait: " : ""}{message}</div>}
      <div style={{ marginTop: 14 }}><Field label="Candidate email (optional) · ای میل"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="candidate@example.com" style={inputStyle()} /></Field></div>
      {references.map((r, index) => <fieldset key={index} style={{ border: "1px solid #d3dfd7", borderRadius: 10, padding: 13, margin: "12px 0 0", minWidth: 0 }}>
        <legend style={{ color: GREEN, fontWeight: 800, fontSize: 16, padding: "0 6px" }}>Reference {index + 1}</legend>
        <div className="mat-reference-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
          <Field label="Name · نام"><input value={r.name} onChange={(e) => update(index, "name", e.target.value)} style={inputStyle()} /></Field>
          <Field label="Mobile number · موبائل نمبر"><input inputMode="tel" value={r.phone} onChange={(e) => update(index, "phone", e.target.value)} style={inputStyle()} /></Field>
          <Field label="Work (optional) · پیشہ"><input value={r.profession} onChange={(e) => update(index, "profession", e.target.value)} style={inputStyle()} /></Field>
          <Field label="City (optional) · شہر"><input value={r.city} onChange={(e) => update(index, "city", e.target.value)} style={inputStyle()} /></Field>
        </div>
        {references.length > 2 && <button type="button" onClick={() => remove(index)} style={{ ...smallButton, marginTop: 10, color: "#8f1d12" }}>Remove</button>}
      </fieldset>)}
      {references.length < 8 && <button type="button" onClick={add} style={{ ...smallButton, marginTop: 12 }}>+ Add another reference</button>}
      <style>{`@media(max-width:700px){.mat-reference-grid{grid-template-columns:1fr!important}}`}</style>
    </section>, host,
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label style={{ display: "block", color: GREEN, fontSize: 16, fontWeight: 700, minWidth: 0 }}>{label}<div style={{ marginTop: 5 }}>{children}</div></label>; }
function inputStyle(): React.CSSProperties { return { border: "1px solid #8fa698", borderRadius: 9, padding: "10px 12px", fontSize: 17, background: "white", boxSizing: "border-box", width: "100%", minHeight: 48 }; }
const smallButton: React.CSSProperties = { border: "1px solid #8fa698", background: "white", color: GREEN, borderRadius: 8, padding: "10px 14px", minHeight: 44, fontSize: 16, fontWeight: 700, cursor: "pointer" };
