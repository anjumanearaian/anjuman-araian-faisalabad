// GOV-03/09: choose up to five photos at once, then answer one question for all of them: agree or not agree.
import { useState } from "react";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { apiClient } from "../../lib/apiClient";
import { uploadFile } from "../../lib/upload";
import type { MatrimonialProfile } from "../../lib/matrimonialStore";
import { SecureMatrimonialImage } from "../SecureMatrimonialImage";
const GREEN = "#1a4d2e", MAX = 5;
export const galleryOf = (profileData: any): { url: string; show: "both" | "hold"; checked: boolean }[] => (Array.isArray(profileData?.gallery) ? profileData.gallery : []).filter((x: any) => x && typeof x.url === "string").map((x: any) => ({ url: x.url, show: x.show === "both" ? "both" : "hold", checked: x.checked === true }));

export function PhotoSet({ photos, agree, onPhotos, onAgree, keepFirst = false, name }: { photos: string[]; agree: boolean | null; onPhotos: (change: (old: string[]) => string[]) => void; onAgree: (v: boolean) => void; keepFirst?: boolean; name: string }) {
  const [left, setLeft] = useState(0), [error, setError] = useState("");
  const add = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(e.target.files || [])], room = MAX - photos.length, files = chosen.slice(0, room); e.target.value = ""; if (!files.length) return;
    setError(chosen.length > room ? `Only ${MAX} photos can be added. · صرف ${MAX} تصویریں لگ سکتی ہیں۔` : ""); setLeft(files.length);
    for (const f of files) {
      try { if (!f.type.startsWith("image/")) throw new Error("Please choose a picture. · تصویر منتخب کریں۔"); const url = await uploadFile(f, "matrimonial-photo"); onPhotos(old => old.length < MAX && !old.includes(url) ? [...old, url] : old); }
      catch (x: any) { setError(x?.message || "One photo could not be uploaded. Please try again."); }
      setLeft(n => n - 1);
    }
  };
  return <div>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{photos.map((url, i) => <div key={url} style={{ position: "relative", width: 92 }}><SecureMatrimonialImage src={url} alt={`Photo ${i + 1}`} style={{ width: 92, height: 108, objectFit: "cover", borderRadius: 9, border: i ? "1px solid #c9d8ce" : `3px solid ${GREEN}`, boxSizing: "border-box" }}/>{i === 0 && <span style={{ display: "block", fontSize: 15, textAlign: "center", color: GREEN, fontWeight: 700 }}>Main · پہلی</span>}
      {!(keepFirst && i === 0) && <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onPhotos(old => old.filter(x => x !== url))} style={{ position: "absolute", top: -6, insetInlineEnd: -8, width: 34, height: 34, borderRadius: "50%", border: "2px solid white", background: "#8f1d12", color: "white", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><X size={18}/></button>}</div>)}</div>
    {photos.length < MAX && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
      <label style={addBtn}>{left > 0 ? <Loader2 className="spin" size={19}/> : <ImagePlus size={19}/>}{left > 0 ? `Uploading ${left}…` : `Choose photos (up to ${MAX}) · تصویریں چنیں`}<input type="file" accept="image/*" multiple disabled={left > 0} onChange={add} style={{ display: "none" }}/></label>
      <label className="mat-camera" style={addBtn}><Camera size={19}/>Take photo · تصویر لیں<input type="file" accept="image/*" capture="user" disabled={left > 0} onChange={add} style={{ display: "none" }}/></label></div>}
    {error && <p role="alert" style={{ color: "#8f1d12", fontSize: 16 }}>{error}</p>}
    <fieldset style={{ border: "1px solid #b9cfc1", borderRadius: 11, padding: "10px 14px", margin: "14px 0 0", minWidth: 0 }}><legend style={{ fontSize: 17, fontWeight: 700, color: GREEN, padding: "0 6px" }}>May we show these photos? · تصویریں دکھا سکتے ہیں؟</legend>
      <p lang="ur" dir="rtl" style={{ fontSize: 18, lineHeight: 1.9, color: "#2f3d35", margin: "0 0 6px" }}>تصویریں صرف اس فیملی کو دکھائی جائیں گی جس کے ساتھ آپ دونوں راضی ہوں۔ عوام کو صرف خاکہ نظر آئے گا۔</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{([[true, "Agree · راضی ہوں"], [false, "Not agree · راضی نہیں"]] as const).map(([v, l]) => <label key={l} style={{ flex: "1 1 130px", display: "flex", alignItems: "center", gap: 10, minHeight: 50, boxSizing: "border-box", border: `2px solid ${agree === v ? GREEN : "#c9d8ce"}`, background: agree === v ? "#eef7f1" : "white", borderRadius: 10, padding: "8px 12px", fontSize: 16, fontWeight: 700, color: "#1f2b24", cursor: "pointer" }}><input type="radio" name={name} checked={agree === v} onChange={() => onAgree(v)} style={{ width: 22, height: 22, flexShrink: 0 }}/>{l}</label>)}</div></fieldset>
  </div>;
}

/** Dashboard panel: add photos or change the answer at any time. The main photo was matched with the CNIC, so it changes only through Edit. */
export function PhotoControls({ profile }: { profile: MatrimonialProfile }) {
  const main = profile.photoUrl || "", [photos, setPhotos] = useState<string[]>([...(main ? [main] : []), ...galleryOf(profile.profileData).map(x => x.url).filter(u => u !== main)]), [agree, setAgree] = useState(profile.privacyData?.photoVisibility === "mutual_interest");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [bad, setBad] = useState(false), [dirty, setDirty] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    try { await apiClient("/matrimonial/mine/" + encodeURIComponent(profile.id) + "/photos", { method: "POST", body: JSON.stringify({ main: agree ? "both" : "hold", gallery: photos.filter(u => u !== main).map(url => ({ url, show: agree ? "both" : "hold" })) }) }); setDirty(false); setBad(false); setMsg("Saved. The office looks at new photos first. · محفوظ ہو گیا۔ نئی تصویر پہلے دفتر دیکھے گا۔"); }
    catch (e: any) { setBad(true); setMsg(e?.message || "Could not save. Please try again."); }
    finally { setBusy(false); }
  };
  return <details style={{ marginTop: 12, background: "#fbfdfb", border: "1px solid #c9d8ce", borderRadius: 10, padding: "6px 14px" }}>
    <summary style={{ cursor: "pointer", color: GREEN, fontWeight: 800, fontSize: 17, minHeight: 46, display: "flex", alignItems: "center" }}>Photos · تصویریں ({photos.length})</summary>
    <div style={{ paddingTop: 10 }}><PhotoSet name={"photos-" + profile.id} photos={photos} agree={agree} keepFirst={Boolean(main)} onPhotos={f => { setPhotos(f); setDirty(true); }} onAgree={v => { setAgree(v); setDirty(true); }}/></div>
    <button type="button" disabled={busy || !dirty} onClick={() => void save()} style={{ background: GREEN, color: "white", border: 0, borderRadius: 9, minHeight: 48, padding: "11px 20px", fontSize: 16, fontWeight: 800, margin: "14px 0 8px", opacity: busy || !dirty ? .5 : 1, cursor: "pointer" }}>{busy ? "Saving…" : "Save · محفوظ کریں"}</button>
    {msg && <p role={bad ? "alert" : "status"} style={{ fontSize: 16, color: bad ? "#8f1d12" : GREEN, fontWeight: 700 }}>{msg}</p>}
  </details>;
}
const addBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, boxSizing: "border-box", border: `1px solid ${GREEN}`, borderRadius: 9, color: GREEN, background: "white", fontWeight: 700, fontSize: 16, padding: "10px 16px", cursor: "pointer" };
