// GOV-03/09: choose up to five photos at once, centre the face, then say who may see them.
import { useState } from "react";
import { Camera, ImagePlus, Loader2, Move, X } from "lucide-react";
import { apiClient } from "../../lib/apiClient";
import { uploadFile } from "../../lib/upload";
import type { MatrimonialProfile } from "../../lib/matrimonialStore";
import { CentreFace, focusOf, photoId, PhotoFrame, type Focus, type FocusMap } from "./PhotoFrame";
const GREEN = "#1a4d2e", MAX = 5;
export const galleryOf = (profileData: any): { url: string; show: "both" | "hold"; checked: boolean }[] => (Array.isArray(profileData?.gallery) ? profileData.gallery : []).filter((x: any) => x && typeof x.url === "string").map((x: any) => ({ url: x.url, show: x.show === "both" ? "both" : "hold", checked: x.checked === true }));

/** Who sees the photos. The public never does, whatever is chosen here. */
export const PHOTO_ANSWERS = [
  { value: "mutual_interest", en: "Every family we approve", ur: "ہر وہ خاندان جسے ہم منظور کریں", note: "Photos open when both families have said yes. · دونوں خاندان ہاں کریں تو تصویر کھلے گی۔" },
  { value: "ask_each", en: "We decide for each family", ur: "ہر خاندان کے لیے الگ فیصلہ", note: "Photos stay closed. You press “Show our photos” for the family you choose. · جسے آپ چاہیں، صرف اسے دکھائیں۔" },
  { value: "admin_only", en: "Only the office", ur: "صرف دفتر", note: "No family sees them. You can change this later. · کوئی خاندان نہیں دیکھے گا۔ بعد میں بدل سکتے ہیں۔" },
] as const;

export function PhotoSet({ photos, answer, focus, onPhotos, onAnswer, onFocus, keepFirst = false, name }: { photos: string[]; answer: string; focus?: FocusMap; onPhotos: (change: (old: string[]) => string[]) => void; onAnswer: (v: string) => void; onFocus: (url: string, f: Focus) => void; keepFirst?: boolean; name: string }) {
  const [left, setLeft] = useState(0), [error, setError] = useState(""), [placing, setPlacing] = useState("");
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
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(128px,150px))", gap: 16 }}>{photos.map((url, i) => <div key={photoId(url)} style={{ position: "relative" }}><PhotoFrame src={url} alt={`Photo ${i + 1}`} width="100%" focus={focusOf(focus, url)}/>
      {i === 0 && <span style={{ position: "absolute", top: 10, insetInlineStart: 10, fontSize: 14, color: "white", background: GREEN, borderRadius: 20, padding: "2px 10px", fontWeight: 700 }}>Main · پہلی</span>}
      <button type="button" onClick={() => setPlacing(url)} style={{ ...addBtn, width: "100%", marginTop: 9, padding: "6px 8px", minHeight: 44, fontSize: 15 }}><Move size={18} style={{ flexShrink: 0 }}/>Centre · چہرہ بیچ میں</button>
      {!(keepFirst && i === 0) && <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onPhotos(old => old.filter(x => x !== url))} style={{ position: "absolute", top: -8, insetInlineEnd: -8, width: 36, height: 36, borderRadius: "50%", border: "2px solid white", background: "#8f1d12", color: "white", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><X size={18}/></button>}</div>)}</div>
    {photos.length < MAX && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
      <label style={addBtn}>{left > 0 ? <Loader2 className="spin" size={19}/> : <ImagePlus size={20} style={{ flexShrink: 0 }}/>}{left > 0 ? `Uploading ${left}…` : `Choose photos (up to ${MAX}) · تصویریں چنیں`}<input type="file" accept="image/*" multiple disabled={left > 0} onChange={add} style={{ display: "none" }}/></label>
      <label className="mat-camera" style={addBtn}><Camera size={20} style={{ flexShrink: 0 }}/>Take photo · تصویر لیں<input type="file" accept="image/*" capture="user" disabled={left > 0} onChange={add} style={{ display: "none" }}/></label></div>}
    {error && <p role="alert" style={{ color: "#8f1d12", fontSize: 16 }}>{error}</p>}
    <fieldset style={{ border: 0, padding: 0, margin: "20px 0 0", minWidth: 0 }}><legend style={{ fontSize: 18, fontWeight: 800, color: GREEN, padding: 0 }}>Who may see the photos? · تصویریں کون دیکھے؟</legend>
      <p style={{ fontSize: 16, lineHeight: 1.7, color: "#2f3d35", margin: "4px 0 10px" }}>The public never sees them. · عوام کو تصویر کبھی نہیں دکھائی جاتی۔</p>
      <div style={{ display: "grid", gap: 10 }}>{PHOTO_ANSWERS.map(a => <label key={a.value} style={{ display: "flex", alignItems: "flex-start", gap: 12, boxSizing: "border-box", border: `2px solid ${answer === a.value ? GREEN : "#c9d8ce"}`, background: answer === a.value ? "#eef7f1" : "white", borderRadius: 12, padding: "12px 14px", cursor: "pointer" }}><input type="radio" name={name} checked={answer === a.value} onChange={() => onAnswer(a.value)} style={{ width: 24, height: 24, flexShrink: 0, marginTop: 2, accentColor: GREEN }}/><span style={{ minWidth: 0 }}><strong style={{ fontSize: 17, color: "#1f2b24" }}>{a.en} · {a.ur}</strong><span style={{ display: "block", fontSize: 16, lineHeight: 1.7, color: "#3d4c44" }}>{a.note}</span></span></label>)}</div></fieldset>
    {placing && <CentreFace src={placing} value={focusOf(focus, placing)} onClose={() => setPlacing("")} onSave={f => { onFocus(placing, f); setPlacing(""); }}/>}
  </div>;
}

/** Dashboard panel: add photos or change the answer at any time. The main photo was matched with the CNIC, so it changes only through Edit. */
export function PhotoControls({ profile, onSaved }: { profile: MatrimonialProfile; onSaved?: () => void }) {
  const main = profile.photoUrl || "", [photos, setPhotos] = useState<string[]>([...(main ? [main] : []), ...galleryOf(profile.profileData).map(x => x.url).filter(u => u !== main)]), [answer, setAnswer] = useState(String(profile.privacyData?.photoVisibility || "admin_only")), [focus, setFocus] = useState<FocusMap>(profile.profileData?.photoFocus || {});
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [bad, setBad] = useState(false), [dirty, setDirty] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    try { await apiClient("/matrimonial/mine/" + encodeURIComponent(profile.id) + "/photos", { method: "POST", body: JSON.stringify({ main: answer === "mutual_interest" ? "both" : answer === "ask_each" ? "ask" : "hold", focus, gallery: photos.filter(u => u !== main).map(url => ({ url, show: answer === "admin_only" ? "hold" : "both" })) }) }); setDirty(false); setBad(false); setMsg("Saved. · محفوظ ہو گیا۔"); onSaved?.(); }
    catch (e: any) { setBad(true); setMsg(e?.message || "Could not save. Please try again."); }
    finally { setBusy(false); }
  };
  return <div>
    <PhotoSet name={"photos-" + profile.id} photos={photos} answer={answer} focus={focus} keepFirst={Boolean(main)} onPhotos={f => { setPhotos(f); setDirty(true); }} onAnswer={v => { setAnswer(v); setDirty(true); }} onFocus={(url, f) => { setFocus(old => ({ ...old, [photoId(url)]: f })); setDirty(true); }}/>
    <button type="button" disabled={busy || !dirty} onClick={() => void save()} style={{ background: GREEN, color: "white", border: 0, borderRadius: 9, minHeight: 50, padding: "11px 22px", fontSize: 17, fontWeight: 800, margin: "16px 0 8px", opacity: busy || !dirty ? .5 : 1, cursor: "pointer" }}>{busy ? "Saving…" : "Save · محفوظ کریں"}</button>
    {msg && <p role={bad ? "alert" : "status"} style={{ fontSize: 16, color: bad ? "#8f1d12" : GREEN, fontWeight: 700 }}>{msg}</p>}
  </div>;
}
const addBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, boxSizing: "border-box", border: `1px solid ${GREEN}`, borderRadius: 9, color: GREEN, background: "white", fontWeight: 700, fontSize: 16, padding: "10px 16px", cursor: "pointer" };
