// GOV-06/09: one look for every candidate photo: same shape, soft gold line, and the face in the middle.
// The family can mark the face once. Only the place of the face is saved; the photo itself is not changed.
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { usePrivateImage } from "../SecureMatrimonialImage";
import { FormDialog } from "./MatrimonialFormDialogs";

const GREEN = "#1a4d2e";
export type Focus = { x: number; y: number; z: number };
export type FocusMap = Record<string, Focus>;
export const photoId = (url: string) => url.split("?")[0].split("/").pop() || "";
export const focusOf = (map: unknown, url: string): Focus | undefined => (map as FocusMap | undefined)?.[photoId(url)];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Size and place of the picture inside a 4:5 frame, in percent, so that the face sits a little above the middle. */
export function placePhoto(ratio: number, focus?: Focus) {
  const box = 0.8, f = focus || { x: 50, y: ratio > 1 ? 45 : 32, z: 1 };
  const w = 100 * f.z * (ratio > box ? ratio / box : 1), h = 100 * f.z * (ratio > box ? 1 : box / ratio);
  return { width: w, height: h, left: clamp(50 - f.x / 100 * w, 100 - w, 0), top: clamp(43 - f.y / 100 * h, 100 - h, 0) };
}

export function PhotoFrame({ src, alt, width = 150, focus, onClick }: { src?: string | null; alt: string; width?: number | string; focus?: Focus; onClick?: () => void }) {
  const { url, failed } = usePrivateImage(src), [ratio, setRatio] = useState(0);
  useEffect(() => setRatio(0), [url]);
  const p = placePhoto(ratio || 0.8, focus);
  return <span className="photo-frame" onClick={onClick} style={{ position: "relative", display: "block", width, maxWidth: "100%", aspectRatio: "4 / 5", borderRadius: 18, overflow: "hidden", flexShrink: 0, background: "linear-gradient(160deg,#eef4ef,#d9e6dd)", border: "3px solid white", boxShadow: "0 0 0 2px #d9bd74, 0 10px 24px rgba(20,60,38,.18)", boxSizing: "border-box" }}>
    {url && !failed ? <img src={url} alt={alt} onLoad={e => { const i = e.currentTarget; if (i.naturalHeight) setRatio(i.naturalWidth / i.naturalHeight); }} style={{ position: "absolute", maxWidth: "none", width: p.width + "%", height: p.height + "%", left: p.left + "%", top: p.top + "%", opacity: ratio ? 1 : 0, transition: "opacity .25s" }}/>
      : <span role="img" aria-label={alt} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#7d9a88" }}><UserRound size={44}/></span>}
  </span>;
}

/** The family taps the face in the full picture and sees the finished frame beside it. */
export function CentreFace({ src, value, onSave, onClose }: { src: string; value?: Focus; onSave: (f: Focus) => void; onClose: () => void }) {
  const { url } = usePrivateImage(src), [f, setF] = useState<Focus>(value || { x: 50, y: 32, z: 1 });
  return <FormDialog title="Centre the face · چہرہ بیچ میں لائیں" onClose={onClose}>
    <p style={{ fontSize: 17, lineHeight: 1.6, color: "#2f3d35", margin: "0 0 12px" }}>Tap the face in the big picture. · بڑی تصویر میں چہرے پر انگلی رکھیں۔</p>
    <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start", justifyContent: "center" }}>
      <button type="button" aria-label="Tap the face" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); if (e.detail === 0) return; setF(o => ({ ...o, x: Math.round(clamp((e.clientX - r.left) / r.width * 100, 0, 100)), y: Math.round(clamp((e.clientY - r.top) / r.height * 100, 0, 100)) })); }} style={{ position: "relative", padding: 0, border: "1px solid #c9d8ce", borderRadius: 10, overflow: "hidden", background: "#eef4ef", cursor: "crosshair", minWidth: 120, minHeight: 120 }}>
        {url && <img src={url} alt="" style={{ display: "block", maxWidth: "min(260px,56vw)", maxHeight: 340 }}/>}
        <span aria-hidden="true" style={{ position: "absolute", left: f.x + "%", top: f.y + "%", width: 34, height: 34, margin: "-17px 0 0 -17px", borderRadius: "50%", border: "3px solid #ffd45e", boxShadow: "0 0 0 2px rgba(0,0,0,.45)", boxSizing: "border-box" }}/>
      </button>
      <PhotoFrame src={src} alt="How it will look" width={140} focus={f}/>
    </div>
    <label style={{ display: "block", fontSize: 17, fontWeight: 700, color: GREEN, marginTop: 16 }}>Closer · قریب<input type="range" min={1} max={3} step={0.1} value={f.z} onChange={e => setF(o => ({ ...o, z: Number(e.target.value) }))} style={{ display: "block", width: "100%", height: 34, accentColor: GREEN }}/></label>
    <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 12 }}>
      <button type="button" onClick={onClose} style={btn}>Cancel</button>
      <button type="button" onClick={() => onSave(f)} style={{ ...btn, background: GREEN, color: "white" }}>Done · ٹھیک ہے</button>
    </div>
  </FormDialog>;
}
const btn: React.CSSProperties = { border: `1px solid ${GREEN}`, background: "white", color: GREEN, borderRadius: 9, padding: "11px 18px", minHeight: 48, fontSize: 17, fontWeight: 700, cursor: "pointer" };
