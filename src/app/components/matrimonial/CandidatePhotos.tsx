// GOV-03/09: several candidate photos. For each one the family chooses "after both families agree" or "not now".
import { useState } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { apiClient } from "../../lib/apiClient";
import { uploadFile } from "../../lib/upload";
import type { MatrimonialProfile } from "../../lib/matrimonialStore";
import { SecureMatrimonialImage } from "../SecureMatrimonialImage";

const GREEN = "#1a4d2e", MAX = 4;
export type Photo = { url: string; show: "both" | "hold" };
type Show = Photo["show"];
export const galleryOf = (profileData: any): (Photo & { checked?: boolean })[] => (Array.isArray(profileData?.gallery) ? profileData.gallery : []).filter((x: any) => x && typeof x.url === "string").map((x: any) => ({ url: x.url, show: x.show === "both" ? "both" : "hold", checked: x.checked === true }));

function When({ name, value, onChange }: { name: string; value: Show; onChange: (v: Show) => void }) {
  return <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}><legend style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>When may the other family see this photo?</legend>
    {([["both", "After both agree · دونوں راضی ہوں تو"], ["hold", "Not now · ابھی نہیں"]] as const).map(([v, l]) => <label key={v} style={{ display: "flex", alignItems: "center", gap: 9, minHeight: 40, fontSize: 16, color: "#1f2b24", cursor: "pointer" }}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} style={{ width: 21, height: 21, flexShrink: 0 }}/>{l}</label>)}</fieldset>;
}
function Tile({ url, title, children }: { url: string; title: string; children: React.ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr)", gap: 14, alignItems: "center", border: "1px solid #c9d8ce", borderRadius: 11, padding: 10, background: "white" }}>
    <SecureMatrimonialImage src={url} alt={title} style={{ width: 96, height: 112, objectFit: "cover", borderRadius: 8 }}/><div style={{ minWidth: 0 }}><strong style={{ color: GREEN, fontSize: 16 }}>{title}</strong>{children}</div></div>;
}

/** Photos besides the main one. Used inside the form and on the dashboard. */
export function ExtraPhotos({ photos, onChange }: { photos: (Photo & { checked?: boolean })[]; onChange: (next: Photo[]) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const add = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) { setError("Choose a picture smaller than 12 MB. · ۱۲ ایم بی سے چھوٹی تصویر منتخب کریں۔"); return; }
    setBusy(true); setError("");
    try { onChange([...photos, { url: await uploadFile(file, "matrimonial-photo"), show: "both" }]); }
    catch (x: any) { setError(x?.message || "The photo could not be uploaded. Please try again."); }
    finally { setBusy(false); }
  };
  return <div data-field="gallery"><div style={{ display: "grid", gap: 10 }}>{photos.map((p, i) => <Tile key={p.url} url={p.url} title={`Photo ${i + 2}`}>
      <When name={"show-" + p.url} value={p.show} onChange={show => onChange(photos.map(x => x.url === p.url ? { ...x, show } : x))}/>
      {p.checked === false && <div style={{ fontSize: 15, color: "#7a4b00" }}>The office checks it first. · پہلے دفتر دیکھے گا۔</div>}
      <button type="button" aria-label={`Remove photo ${i + 2}`} onClick={() => onChange(photos.filter(x => x.url !== p.url))} style={{ display: "inline-flex", gap: 6, alignItems: "center", border: 0, background: "none", color: "#8f1d12", fontSize: 16, fontWeight: 700, minHeight: 40, padding: 0, cursor: "pointer" }}><Trash2 size={17}/>Remove · ہٹائیں</button></Tile>)}</div>
    {photos.length < MAX && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
      <label style={addBtn}>{busy ? <Loader2 className="spin" size={19}/> : <ImagePlus size={19}/>}{busy ? "Uploading…" : "Add another photo · مزید تصویر"}<input type="file" accept="image/*" disabled={busy} onChange={add} style={{ display: "none" }}/></label>
      <label className="mat-camera" style={addBtn}><Camera size={19}/>Take photo · تصویر لیں<input type="file" accept="image/*" capture="user" disabled={busy} onChange={add} style={{ display: "none" }}/></label></div>}
    {error && <p role="alert" style={{ color: "#8f1d12", fontSize: 16 }}>{error}</p>}</div>;
}

/** Dashboard panel: change photos and their timing at any time, without sending the whole form again. */
export function PhotoControls({ profile }: { profile: MatrimonialProfile }) {
  const [main, setMain] = useState<Show>(profile.privacyData?.photoVisibility === "mutual_interest" ? "both" : "hold"), [photos, setPhotos] = useState<(Photo & { checked?: boolean })[]>(galleryOf(profile.profileData));
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [bad, setBad] = useState(false), [dirty, setDirty] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    try {
      const r = await apiClient<{ gallery: (Photo & { checked: boolean })[] }>("/matrimonial/mine/" + encodeURIComponent(profile.id) + "/photos", { method: "POST", body: JSON.stringify({ main, gallery: photos.map(({ url, show }) => ({ url, show })) }) });
      setPhotos(r.gallery); setDirty(false); setBad(false); setMsg("Saved · محفوظ ہو گیا");
    } catch (e: any) { setBad(true); setMsg(e?.message || "Could not save. Please try again."); }
    finally { setBusy(false); }
  };
  return <details style={{ marginTop: 12, background: "#fbfdfb", border: "1px solid #c9d8ce", borderRadius: 10, padding: "6px 14px" }}>
    <summary style={{ cursor: "pointer", color: GREEN, fontWeight: 800, fontSize: 17, minHeight: 46, display: "flex", alignItems: "center" }}>Photos · تصویریں ({(profile.photoUrl ? 1 : 0) + photos.length})</summary>
    <p style={{ fontSize: 16, lineHeight: 1.65, color: "#2f3d35" }}>Choose when the other family may see each photo. Until then they see only a drawing. The public never sees a photo.</p>
    <p lang="ur" dir="rtl" style={{ fontSize: 18, lineHeight: 1.9, color: "#2f3d35" }}>ہر تصویر کے لیے بتائیں کہ دوسری فیملی کب دیکھ سکے۔ تب تک صرف خاکہ نظر آئے گا۔ عوام کو کوئی تصویر نہیں دکھائی جاتی۔ جو تصویر ایک بار دیکھ لی جائے وہ واپس نہیں ہو سکتی۔</p>
    <div style={{ display: "grid", gap: 10 }}>{profile.photoUrl && <Tile url={profile.photoUrl} title="Main photo · پہلی تصویر"><When name={"main-" + profile.id} value={main} onChange={v => { setMain(v); setDirty(true); }}/></Tile>}
      <ExtraPhotos photos={photos} onChange={v => { setPhotos(v); setDirty(true); }}/></div>
    {main === "hold" && photos.some(p => p.show === "both") && <p style={{ fontSize: 16, color: "#7a4b00" }}>The main photo is on “Not now”, so no photo opens yet. · پہلی تصویر "ابھی نہیں" پر ہے، اس لیے کوئی تصویر نہیں کھلے گی۔</p>}
    <button type="button" disabled={busy || !dirty} onClick={() => void save()} style={{ background: GREEN, color: "white", border: 0, borderRadius: 9, minHeight: 48, padding: "11px 20px", fontSize: 16, fontWeight: 800, margin: "14px 0 8px", opacity: busy || !dirty ? .5 : 1, cursor: "pointer" }}>{busy ? "Saving…" : "Save photos · محفوظ کریں"}</button>
    {msg && <p role={bad ? "alert" : "status"} style={{ fontSize: 16, color: bad ? "#8f1d12" : GREEN, fontWeight: 700 }}>{msg}</p>}
  </details>;
}
const addBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, boxSizing: "border-box", border: `1px solid ${GREEN}`, borderRadius: 9, color: GREEN, background: "white", fontWeight: 700, fontSize: 16, padding: "10px 16px", cursor: "pointer" };
