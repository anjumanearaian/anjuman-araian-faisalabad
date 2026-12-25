// GOV-06/09: one well-ordered biodata, like a CV: for the family itself, for an approved family, and for print or PDF.
// It only draws what the server sent; nothing is fetched or unlocked here.
import { MapPin, Phone } from "lucide-react";
import { CandidateAvatar } from "./CandidateAvatar";
import { focusOf, PhotoFrame } from "./PhotoFrame";
const GREEN = "#1a4d2e";
type Row = [string, unknown];
const feet = (cm?: number) => { if (!cm) return ""; const inches = Math.round(cm / 2.54); return `${Math.floor(inches / 12)} ft ${inches % 12} in`; };
const count = (total?: string, married?: string) => total ? `${total}${married ? ` (${married} married)` : ""}` : "";

/** The same words and order for the page and for the PDF file. */
export function biodataSections(p: any) {
  const d = p.details || {}, f = d.family || {}, w = d.work || {}, want = d.wishes || {}, r = (rows: Row[]) => rows.map(([k, v]) => [k, String(v ?? "").trim()] as [string, string]).filter(([, v]) => v);
  return {
    line: [p.profession, p.education, [p.city, p.country].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
    chips: [p.age && `${p.age} years`, feet(p.heightCm), p.weightKg && `${p.weightKg} kg`, p.maritalStatus, p.gender === "female" ? "Female" : "Male"].filter(Boolean).map(String),
    sections: [
      { title: "About · تعارف", text: f.aboutMe as string | undefined },
      { title: "Education and work · تعلیم اور کام", rows: r([["Education", p.education], ["Degree", d.degree], ["Work", p.profession], ["Type", w.type], ["Position", w.designation], ["Business", [w.businessName, w.businessNature].filter(Boolean).join(", ")]]) },
      { title: "Family · خاندان", rows: r([["Father", [f.fatherName, f.fatherOccupation].filter(Boolean).join(", ")], ["Mother's work", f.motherOccupation], ["Brothers", count(f.brothers, f.brothersMarried)], ["Sisters", count(f.sisters, f.sistersMarried)], ["Biradari", f.biradari], ["Family type", d.familySetup], ["House", f.houseStatus], ["Mother tongue", f.motherTongue], ["Children", d.children]]) },
      { title: "About the family · خاندان کے بارے میں", text: f.aboutFamily as string | undefined },
      { title: "Personal · ذاتی", rows: r([["Home district", d.homeDistrict], ["Nationality", d.nationality], ["Sect", d.sect], ["Languages", d.languages], ["Interests", d.hobbies], ["After marriage", d.relocation], ["When to marry", d.timeline]]) },
      { title: "Looking for · کیسا رشتہ چاہیے", rows: r([["Age", want.age], ["Education", want.education], ["Work", want.profession], ["City", want.city], ["Country", want.country], ["Marital status", want.maritalStatus], ["More", want.notes]]) },
    ],
  };
}

export function Biodata({ person: p, photos, contact, references, own = false }: { person: any; photos: string[]; contact?: string; references?: any[]; own?: boolean }) {
  const { chips, sections } = biodataSections(p), focus = p.photoFocus || p.profileData?.photoFocus;
  return <article className="biodata" aria-label="Biodata">
    <header className="bio-top">
      <div className="bio-photo">{photos[0] ? <PhotoFrame src={photos[0]} alt={p.name || "Candidate"} width="100%" focus={focusOf(focus, photos[0])}/> : <CandidateAvatar gender={p.gender} size={150} locked={!own}/>}</div>
      <div style={{ minWidth: 0 }}>
        <p className="bio-org">Anjuman-e-Araian Faisalabad</p>
        <h1><bdi>{p.name || p.profileCode}</bdi></h1>
        <p className="bio-line"><bdi>{[p.profession, p.education].filter(Boolean).join(" · ")}</bdi></p>
        <p className="bio-line"><MapPin size={18} aria-hidden="true"/> <bdi>{[p.city, p.country].filter(Boolean).join(", ")}</bdi></p>
        <ul className="bio-chips">{chips.map(x => <li key={x}>{x}</li>)}</ul>
      </div>
    </header>
    <div className="bio-body">
      {contact && <Part title="Contact · رابطہ"><p className="bio-contact"><Phone size={20} aria-hidden="true"/><a dir="ltr" href={"tel:" + contact.replace(/[^\d+]/g, "")}>{contact}</a></p></Part>}
      {sections.map(x => x.text ? <Part key={x.title} title={x.title}><p dir="auto">{x.text}</p></Part> : x.rows ? <Rows key={x.title} title={x.title} rows={x.rows}/> : null)}
      {references && references.length > 0 && <Part title="References · حوالہ جات"><ul className="bio-refs">{references.map((r, i) => <li key={i}><strong><bdi>{r.name}</bdi></strong> <span>{[r.profession, r.city].filter(Boolean).join(", ")}</span> <a dir="ltr" href={"tel:" + String(r.phone || "").replace(/[^\d+]/g, "")}>{r.phone}</a></li>)}</ul></Part>}
      {photos.length > 1 && <Part title="More photos · مزید تصویریں"><div className="bio-gallery">{photos.slice(1).map((u, i) => <PhotoFrame key={u} src={u} alt={`Photo ${i + 2}`} width={150} focus={focusOf(focus, u)}/>)}</div></Part>}
    </div>
    <footer className="bio-foot"><strong>{p.profileCode}</strong><span>The Anjuman only connects families. It has not checked these details. Please check for yourself. · انجمن صرف خاندانوں کو ملاتی ہے۔ چھان بین خود کریں۔</span></footer>
    <style>{CSS}</style>
  </article>;
}
function Part({ title, children }: { title: string; children: React.ReactNode }) { return <section><h2>{title}</h2>{children}</section>; }
function Rows({ title, rows }: { title: string; rows: Row[] }) {
  const shown = rows.filter(([, v]) => String(v ?? "").trim());
  return shown.length ? <Part title={title}><dl>{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd dir="auto">{String(v)}</dd></div>)}</dl></Part> : null;
}
const CSS = `
.biodata{background:white;border-radius:18px;overflow:hidden;box-shadow:0 10px 34px rgba(20,60,38,.12);font-size:18px;line-height:1.6;color:#1f2b24}
.bio-top{display:grid;grid-template-columns:180px minmax(0,1fr);gap:26px;align-items:center;background:linear-gradient(120deg,#123f29,#1f6a43);color:white;padding:26px 28px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bio-org{margin:0;color:#f0d58d;font-weight:700;font-size:16px}
.bio-top h1{margin:2px 0 6px;font-size:34px;font-weight:800;line-height:1.25;color:white;overflow-wrap:anywhere}
.bio-line{margin:3px 0;font-size:19px;color:#eaf4ee}.biodata .bio-line svg{display:inline-block;vertical-align:-3px}
.bio-chips{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0;padding:0}
.bio-chips li{background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:4px 14px;font-size:17px;font-weight:700}
.bio-body{padding:10px 28px 22px}
.bio-body section{padding:18px 0 4px;break-inside:avoid}
.bio-body h2{margin:0 0 8px;color:${GREEN};font-size:21px;font-weight:700;border-bottom:2px solid #e3cf98;padding-bottom:5px}
.bio-body p{margin:4px 0;overflow-wrap:anywhere;white-space:pre-line}
.bio-body dl{margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px 30px}
.bio-body dl>div{display:grid;grid-template-columns:130px minmax(0,1fr);gap:10px;padding:6px 0;border-bottom:1px dashed #dbe5de}
.bio-body dt{color:#4a5a51}.bio-body dd{margin:0;font-weight:700;overflow-wrap:anywhere}
.bio-contact{display:flex;gap:10px;align-items:center;color:${GREEN}}.bio-contact a{color:${GREEN};font-size:24px;font-weight:800}
.bio-refs{list-style:none;margin:0;padding:0}.bio-refs li{padding:7px 0;border-bottom:1px dashed #dbe5de}.bio-refs a{color:${GREEN};font-weight:800;white-space:nowrap}
.bio-gallery{display:flex;flex-wrap:wrap;gap:16px;padding:6px 3px}
.bio-foot{display:flex;gap:14px;flex-wrap:wrap;background:#f6f1e4;padding:14px 28px;font-size:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.bio-foot span{flex:1 1 260px}
@media(max-width:760px){.bio-top{grid-template-columns:1fr;justify-items:center;text-align:center;padding:24px 18px}.bio-photo{width:180px;display:grid;justify-items:center}.bio-chips{justify-content:center}.bio-top h1{font-size:28px}.bio-body{padding:6px 18px 18px}.bio-body dl{grid-template-columns:1fr}.bio-body dl>div{grid-template-columns:120px minmax(0,1fr)}.bio-foot{padding:14px 18px}}
@media print{@page{size:A4;margin:11mm}
 body.bio-print *{visibility:hidden}body.bio-print .biodata,body.bio-print .biodata *{visibility:visible}
 body.bio-print header:not(.bio-top),body.bio-print footer:not(.bio-foot),body.bio-print nav,body.bio-print .no-print,body.bio-print .desk-shortcut{display:none!important}
 body.bio-print .biodata{box-shadow:none;border-radius:0;font-size:14pt;line-height:1.5}
 body.bio-print .bio-page{padding:0!important;margin:0!important;max-width:none!important}
 .bio-top{grid-template-columns:45mm 1fr!important;text-align:start!important;justify-items:start!important}.bio-photo{width:45mm!important}.bio-top h1{font-size:26pt!important}.bio-line,.bio-chips li{font-size:14pt!important}.bio-chips{justify-content:flex-start!important}
 .bio-body h2{font-size:16pt}.bio-body dl{grid-template-columns:1fr 1fr!important}.bio-body dl>div{grid-template-columns:36mm minmax(0,1fr)!important}.bio-contact a{font-size:18pt}.bio-foot{font-size:12pt}}
`;
