import { COUNTRY_CHOICES } from "../lib/countries";
import { isOverseasCategory } from "../lib/membershipCategory";
import { publicTiers } from "../lib/settingsStore";
import { PageHeader } from "../components/PageHeader";
import { Flag } from "../components/Flag";
import { usePageText } from "../lib/siteContentStore";
import { useSiteSettings } from "../lib/useSiteSettings";
import { Globe, Phone, Mail, MessageCircle, MapPin } from "lucide-react";
import { useState, useEffect } from "react";
import { fetchOverseasCountries, type OverseasCountry } from "../lib/overseasStore";
import { whatsappLinkFor } from "../lib/whatsapp";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";
const link = { display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, color: GREEN, fontSize: 16, fontWeight: 700, textDecoration: "none", overflowWrap: "anywhere" } as const;

/** The contact person of a chapter. Also used on the contact page. An empty email shows the main email of the Anjuman. */
export function ChapterContact({ chapter, email }: { chapter: OverseasCountry["chapters"][number]; email: string }) {
  const wa = chapter.phone && whatsappLinkFor(chapter.phone, "Assalam-o-Alaikum"), mail = chapter.email || email;
  return <div style={{ minWidth: 0 }}>
    {chapter.city && <p style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 4px", color: "#4a584f", fontSize: 15 }}><MapPin size={16} color={GOLD} aria-hidden />{chapter.city}{chapter.established && `, since ${chapter.established}`}</p>}
    {chapter.coordinator && <div style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700, color: "#1f2b24" }} dir="auto">{chapter.coordinator}<span style={{ display: "block", fontSize: 14, fontWeight: 400, color: "#4a584f" }}>Chapter coordinator</span></div>}
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0 20px" }}>
      {chapter.phone && <a href={`tel:${chapter.phone.replace(/[^+\d]/g, "")}`} style={link} dir="ltr"><Phone size={16} color={GOLD} aria-hidden />{chapter.phone}</a>}
      {wa && <a href={wa} target="_blank" rel="noreferrer" style={link}><MessageCircle size={16} color={GOLD} aria-hidden />WhatsApp</a>}
      {mail && <a href={`mailto:${mail}`} style={{ ...link, fontSize: "clamp(13px,3.7vw,15px)" }}><Mail size={16} color={GOLD} aria-hidden />{mail}</a>}
    </div>
  </div>;
}
function Country({ row, email }: { row: OverseasCountry; email: string }) {
  const [all, setAll] = useState(false), people = all ? row.people : row.people.slice(0, 12);
  return <article id={row.code || undefined} style={{ background: "white", borderRadius: 12, border: "1px solid #dfe6e1", overflow: "hidden", scrollMarginTop: 100 }}>
    <header style={{ background: "#f8f5ef", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, borderBottom: `3px solid ${GOLD}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}><Flag flag="" country={row.country} width={52} /><h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, margin: 0, overflowWrap: "anywhere" }}>{row.country}</h3></div>
      <p style={{ margin: 0, textAlign: "right", color: "#4a584f", fontSize: 14 }}><strong style={{ display: "block", color: "#8a5f10", fontSize: 24, lineHeight: 1.1 }}>{row.members.toLocaleString("en-US")}</strong>{row.members === 1 ? "member" : "members"}</p>
    </header>
    <div style={{ padding: 20, display: "grid", gap: 18 }}>
      {row.chapters.map((chapter) => <ChapterContact key={chapter.id} chapter={chapter} email={email} />)}
      {!row.chapters.length && <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "#33413a" }}>This chapter is new. Its contact person will be named soon.{email && <> Until then, write to <a href={`mailto:${email}`} style={{ color: GREEN, fontWeight: 700, overflowWrap: "anywhere" }}>{email}</a>.</>}</p>}
      {people.length > 0 && <div><h4 style={{ margin: "0 0 10px", color: GREEN, fontSize: 16 }}>Members in {row.country}</h4>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,200px),1fr))", gap: 12 }}>{people.map((p) => <li key={p.memberNo} style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
          <span aria-hidden style={{ position: "relative", width: 46, height: 46, borderRadius: "50%", overflow: "hidden", background: "#e4f0e8", color: GREEN, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 19, flex: "none" }}>{p.name.slice(0, 1)}{p.photo && <img src={p.photo} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} style={{ position: "absolute", inset: 0, width: 46, height: 46, objectFit: "cover" }} />}</span>
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}><strong style={{ display: "block", fontSize: 16, color: "#1f2b24" }}>{p.name}</strong><span style={{ fontSize: 14, color: "#4a584f" }}>{[p.post, p.city].filter(Boolean).join(", ")}</span></span></li>)}</ul>
        {row.people.length > 12 && !all && <button type="button" onClick={() => setAll(true)} style={{ marginTop: 14, minHeight: 44, padding: "0 18px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, font: "inherit", fontWeight: 700, fontSize: 16, cursor: "pointer" }}>Show all {row.people.length}</button>}</div>}
    </div>
  </article>;
}

export function OverseasPage() {
  const t = usePageText("overseas"), { settings } = useSiteSettings(), email = t.join_email || settings.contactEmail || "";
  const [rows, setRows] = useState<OverseasCountry[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { let live = true; fetchOverseasCountries().then((r) => { if (live) setRows(r); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, []);
  const fees = publicTiers(settings.membershipTiers).filter((tier) => isOverseasCategory(tier.type)).map((tier) => tier.fee).join(" or ");
  const total = (rows || []).reduce((sum, row) => sum + row.members, 0);
  return (
    <div>
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "Overseas Members"]} />

      <section style={{ backgroundColor: GREEN, padding: "40px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24, textAlign: "center" }} className="overseas-stats">
          {[
            { value: rows ? String(rows.length) : "", label: rows?.length === 1 ? "Country" : "Countries" },
            { value: rows ? total.toLocaleString("en-US") : "", label: "Overseas Members" },
            { value: t.first_chapter, label: "First Chapter Founded" },
          ].filter((s) => s.value).map((s) => (
            <div key={s.label}>
              <div style={{ color: "#e6c67c", fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 700 }}>{s.value}</div>
              <div style={{ color: "white", fontSize: 15, marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "56px 24px" }}>
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 30, fontWeight: 700 }}>{t.heading}</h2>
          <div style={{ width: 56, height: 3, backgroundColor: GOLD, borderRadius: 2, margin: "12px auto 0" }} />
          <p style={{ color: "#4a584f", fontSize: 16, lineHeight: 1.7, margin: "16px auto 0", maxWidth: 560 }} dir="auto">{t.intro}</p>
        </div>
        {!rows && !failed && <p role="status" style={{ textAlign: "center", fontSize: 16 }}>Loading chapters…</p>}
        {failed && <p role="alert" style={{ textAlign: "center", fontSize: 16 }}>The chapters could not be loaded. Please open the page again.</p>}
        <div style={{ display: "grid", gap: 24 }}>{rows?.map((row) => <Country key={row.country} row={row} email={settings.contactEmail || ""} />)}</div>

        {/* Join overseas */}
        <div style={{ marginTop: 56, backgroundColor: "#e4f0e8", borderRadius: 14, padding: "36px 40px", border: `1px solid rgba(26,77,46,0.12)`, display: "grid", gridTemplateColumns: "1fr auto", gap: 24, alignItems: "center" }} className="join-overseas">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
              <Globe size={28} color={GREEN} />
              <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, margin: 0 }}>{t.join_heading}</h3>
            </div>
            <p style={{ color: "#33413a", fontSize: 16, lineHeight: 1.7 }} dir="auto">
              {t.join_text}{email && <> Contact us at <a href={`mailto:${email}`} style={{ color: GREEN, fontWeight: 700, overflowWrap: "anywhere" }}>{email}</a>.</>}
            </p>
          </div>
          <form action="/member/register" method="get" style={{ display: "grid", gap: 10, minWidth: "min(100%,260px)" }}>
            <label style={{ color: GREEN, fontWeight: 700, fontSize: 16, display: "grid", gap: 6 }}>Country where you live · ملک<select name="country" required defaultValue="" style={{ minHeight: 48, fontSize: 16, padding: "8px 12px", borderRadius: 8, border: "1px solid #9fb0a5", background: "white", color: "#1f2b24", width: "100%" }}><option value="" disabled>Choose your country</option>{COUNTRY_CHOICES.filter((c) => c !== "Pakistan").map((c) => <option key={c}>{c}</option>)}</select></label>
            <button type="submit" style={{ minHeight: 48, background: GREEN, color: "white", border: 0, borderRadius: 8, font: "inherit", fontSize: 16, fontWeight: 700, cursor: "pointer" }}>Open the membership form</button>
            {fees && <span style={{ fontSize: 15, color: "#33413a" }}>Fee: {fees}</span>}
          </form>
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) { .join-overseas { grid-template-columns: 1fr !important; } }
        @media (max-width: 500px) { .overseas-stats { gap: 12px !important; } .join-overseas { padding: 24px 20px !important; } }
      `}</style>
    </div>
  );
}
