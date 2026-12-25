// GOV-03/06/09: save the own biodata as a PDF file, or send it on WhatsApp. The family decides whether the photo and the number go with it.
import { useRef, useState } from "react";
import { FileDown, Loader2, MessageCircle } from "lucide-react";
import { saveFile, sheetPdf } from "../../lib/sheetPdf";
import { privateImageBlob } from "../SecureMatrimonialImage";
import { biodataSections } from "./Biodata";
import { focusOf, placePhoto } from "./PhotoFrame";
export function BiodataShare({ profile: p }: { profile: any }) {
  const [full, setFull] = useState(false), [busy, setBusy] = useState(""), [note, setNote] = useState<{ text: string; bad?: boolean; whatsapp?: boolean } | null>(null), made = useRef<{ full: boolean; file: File } | null>(null);
  const make = async () => {
    if (made.current?.full === full) return made.current.file;
    const person = { ...p, weightKg: p.weightKg || p.profileData?.weightKg }, photo = full && p.photoUrl ? await privateImageBlob(p.photoUrl).catch(() => null) : null, { chips, line, sections } = biodataSections(person);
    const file = await sheetPdf({ file: `Biodata-${p.profileCode || "file"}.pdf`, title: p.name || p.profileCode, line, chips, photo, focus: p.photoUrl ? focusOf(p.profileData?.photoFocus, p.photoUrl) : undefined, place: placePhoto,
      sections: full && p.contact ? [{ title: "Contact · رابطہ", rows: [["Phone", p.contact]] }, ...sections] : sections, note: `${p.profileCode || ""}. The Anjuman only connects families. Please check for yourself.` });
    made.current = { full, file }; return file;
  };
  const run = async (what: "pdf" | "whatsapp") => {
    setBusy(what); setNote(null);
    try {
      const file = await make();
      if (what === "whatsapp" && matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: "Biodata" }); }
        catch (e: any) { if (e?.name === "NotAllowedError") setNote({ text: "The PDF is ready. Press WhatsApp once more. · پی ڈی ایف تیار ہے، واٹس ایپ دوبارہ دبائیں۔" }); else if (e?.name !== "AbortError") throw e; }
      } else {
        saveFile(file);
        setNote(what === "pdf" ? { text: "The PDF is saved in your downloads. · پی ڈی ایف محفوظ ہو گئی۔" } : { text: "The PDF is saved. Open WhatsApp and attach it to your message. · پی ڈی ایف محفوظ ہو گئی، واٹس ایپ میں ساتھ لگا دیں۔", whatsapp: true });
      }
    } catch (e: any) { setNote({ text: e?.message || "The PDF could not be made. Please try again.", bad: true }); } finally { setBusy(""); }
  };
  return <section aria-label="Save or send biodata" style={{ background: "#f6faf7", border: "1px solid #c9d8ce", borderRadius: 14, padding: 14 }}>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <button type="button" disabled={Boolean(busy)} onClick={() => void run("pdf")} style={btn}>{busy === "pdf" ? <Loader2 className="spin" size={20} style={fix}/> : <FileDown size={20} style={fix}/>}Save PDF · پی ڈی ایف</button>
      <button type="button" disabled={Boolean(busy)} onClick={() => void run("whatsapp")} style={{ ...btn, background: "#15803d" }}>{busy === "whatsapp" ? <Loader2 className="spin" size={20} style={fix}/> : <MessageCircle size={20} style={fix}/>}WhatsApp · واٹس ایپ</button>
    </div>
    <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, minHeight: 40, fontSize: 16, lineHeight: 1.6, color: "#1f2b24", cursor: "pointer" }}><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} style={{ width: 22, height: 22, flexShrink: 0, accentColor: "#1a4d2e" }}/><span>Put our photo and phone number on it · تصویر اور فون نمبر بھی شامل کریں</span></label>
    {note && <p role={note.bad ? "alert" : "status"} style={{ margin: "8px 0 0", fontSize: 16, lineHeight: 1.7, fontWeight: 700, color: note.bad ? "#8f1d12" : "#1a4d2e" }}>{note.text}{note.whatsapp && <> <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer" style={{ color: "#15803d" }}>Open WhatsApp</a></>}</p>}
  </section>;
}
const fix = { flexShrink: 0 } as const;
const btn: React.CSSProperties = { flex: "1 1 200px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9, border: 0, borderRadius: 10, background: "#1a4d2e", color: "white", minHeight: 52, padding: "10px 16px", fontSize: 17, fontWeight: 700, cursor: "pointer" };
