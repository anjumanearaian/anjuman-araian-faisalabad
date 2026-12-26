import { HeardAbout } from "../components/HeardAbout";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Flag } from "../components/Flag";
import { ChapterContact } from "./OverseasPage";
import { fetchOverseasCountries, type OverseasCountry } from "../lib/overseasStore";
import { useSiteSettings } from "../lib/useSiteSettings";
import { PageHeader } from "../components/PageHeader";
import { Clock, ExternalLink, Mail, MapPin, MessageCircle, Phone, Send, CheckCircle } from "lucide-react";
import { useOffices, usePageText } from "../lib/siteContentStore";
import { whatsappLinkFor } from "../lib/whatsapp";
import { createMessage } from "../lib/messageStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

type Person = { role: string; name: string; phone: string };

const blank = { name: "", email: "", phone: "", subject: "", message: "" };

const telHref = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;

export function ContactPage() {
  const t = usePageText("contact");
  const offices = useOffices(), { settings } = useSiteSettings(), [abroad, setAbroad] = useState<OverseasCountry[]>([]);
  useEffect(() => { let live = true; fetchOverseasCountries().then((r) => { if (live) setAbroad(r.filter((row) => row.chapters.some((c) => c.coordinator || c.phone || c.email))); }).catch(() => { /* the offices above still show */ }); return () => { live = false; }; }, []);
  const people = t.people as Person[];
  const [form, setForm] = useState(() => ({ ...blank, email: localStorage.getItem("araian_verified_email") || "" }));
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      await createMessage({
        type: "contact",
        name: form.name,
        email: form.email,
        phone: form.phone,
        message: `Subject: ${form.subject}\n\n${form.message}`,
      });
      setSent(true);
      setForm(blank);
      setTimeout(() => setSent(false), 5000);
    } catch (err) {
      console.error("Failed to send message", err);
      alert("Failed to send message. Please try again.");
    }
  };

  return (
    <div className="aea-form-page">
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "Contact"]} />

      <section id="offices" style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 0", scrollMarginTop: 110 }}>
        <h2 dir="auto" style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, margin: "0 0 6px" }}>{t.offices_heading}</h2>
        <div style={{ width: 48, height: 3, backgroundColor: GOLD, borderRadius: 2, marginBottom: 22 }} />
        <div className="office-grid">
          {offices.map((office) => {
            const wa = office.whatsapp && whatsappLinkFor(office.whatsapp, "Assalam-o-Alaikum");
            return <article key={office.id} className="office-card" dir="auto">
              <p className="office-card__type">{office.type}</p>
              <h3>{office.name}</h3>
              <p><MapPin size={16} color={GOLD} /><span>{office.address}{[office.city, office.country].filter((part) => part && !office.address.toLowerCase().includes(part.toLowerCase())).length > 0 && <small>{[office.city, office.country].filter(Boolean).join(", ")}</small>}</span></p>
              {office.phone && <p><Phone size={16} color={GOLD} /><a href={telHref(office.phone)} dir="ltr">{office.phone}</a></p>}
              {wa && <p><MessageCircle size={16} color={GOLD} /><a href={wa} target="_blank" rel="noreferrer" dir="ltr">WhatsApp {office.whatsapp}</a></p>}
              {office.email && <p><Mail size={16} color={GOLD} /><a href={`mailto:${office.email}`}>{office.email}</a></p>}
              {office.hours && <p><Clock size={16} color={GOLD} /><span>{office.hours}</span></p>}
              {office.mapUrl && <p><ExternalLink size={16} color={GOLD} /><a href={office.mapUrl} target="_blank" rel="noreferrer">Open map</a></p>}
            </article>;
          })}
        </div>
      </section>

      {abroad.length > 0 && <section id="overseas" style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 0", scrollMarginTop: 110 }}>
        <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, margin: "0 0 6px" }}>Overseas chapters</h2>
        <div style={{ width: 48, height: 3, backgroundColor: GOLD, borderRadius: 2, marginBottom: 22 }} />
        <div className="office-grid">{abroad.map((row) => <article key={row.country} className="office-card">
          <h3 style={{ display: "flex", alignItems: "center", gap: 12 }}><Flag country={row.country} width={40} />{row.country}</h3>
          <div style={{ display: "grid", gap: 16 }}>{row.chapters.map((c) => <ChapterContact key={c.id} chapter={c} email={settings.contactEmail || ""} />)}</div>
        </article>)}</div>
        <Link to="/overseas" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, marginTop: 14, color: GREEN, fontSize: 16, fontWeight: 700 }}>See all countries and members</Link>
      </section>}

      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 56px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 48 }} className="contact-layout">
          {/* People */}
          <div>
            <h2 dir="auto" style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, marginBottom: 6 }}>{t.heading}</h2>
            <div style={{ width: 48, height: 3, backgroundColor: GOLD, borderRadius: 2, marginBottom: 24 }} />
            {people.length > 0 && <div style={{ backgroundColor: "#f8f5ef", borderRadius: 10, padding: 18, border: `1px solid rgba(200,160,74,0.35)`, display: "grid", gap: 16 }}>
              {people.map((contact, i) => (
                <div key={i} dir="auto">
                  <p style={{ margin: 0, color: "#555", fontSize: 14, fontWeight: 700 }}>{contact.role}</p>
                  <p style={{ margin: "2px 0 5px", color: GREEN, fontSize: 16, fontWeight: 700 }}>{contact.name}</p>
                  {contact.phone && <a href={telHref(contact.phone)} dir="ltr" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#444", fontSize: 15, minHeight: 32, textDecoration: "none" }}>
                    <Phone size={15} color={GOLD} /> {contact.phone}
                  </a>}
                </div>
              ))}
            </div>}
          </div>

          {/* Form */}
          <div className="contact-form" style={{ backgroundColor: "white", borderRadius: 14, padding: "36px 32px", boxShadow: "0 4px 24px rgba(0,0,0,0.07)", border: `1px solid rgba(26,77,46,0.08)` }}>
            {sent ? (
              <div style={{ textAlign: "center", padding: "48px 0" }}>
                <CheckCircle size={52} color={GREEN} style={{ margin: "0 auto 16px" }} />
                <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Message Sent!</h3>
                <p style={{ color: "#666", fontSize: 15, lineHeight: 1.8 }}>{t.sent_text}</p>
              </div>
            ) : (
              <>
                <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, marginBottom: 24 }}>{t.form_heading}</h3>
                <form onSubmit={submit}>
                  <div className="aea-form-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16, marginBottom: 16 }}>
                    {[{ key: "name", label: "Full Name *", type: "text", placeholder: "Ch. Muhammad Ali" }, { key: "email", label: "Email *", type: "email", placeholder: "you@example.com" }].map(({ key, label, type, placeholder }) => (
                      <div key={key}>
                        <label style={{ display: "block", color: GREEN, fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{label}</label>
                        <input required type={type} placeholder={placeholder} value={form[key as keyof typeof form]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                          style={{ width: "100%", padding: "10px 14px", border: `1px solid rgba(26,77,46,0.2)`, borderRadius: 7, fontSize: 15, minHeight:44, boxSizing: "border-box" }} />
                      </div>
                    ))}
                  </div>
                  {[{ key: "phone", label: "Phone Number", type: "tel", placeholder: "+92 300 000 0000" }, { key: "subject", label: "Subject *", type: "text", placeholder: "Membership Inquiry" }].map(({ key, label, type, placeholder }) => (
                    <div key={key} style={{ marginBottom: 16 }}>
                      <label style={{ display: "block", color: GREEN, fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{label}</label>
                      <input type={type} placeholder={placeholder} value={form[key as keyof typeof form]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                        style={{ width: "100%", padding: "10px 14px", border: `1px solid rgba(26,77,46,0.2)`, borderRadius: 7, fontSize: 14, boxSizing: "border-box" }} />
                    </div>
                  ))}
                  <div style={{ marginBottom: 24 }}>
                    <label style={{ display: "block", color: GREEN, fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Message *</label>
                    <textarea required rows={5} placeholder="How can we help you?" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                      style={{ width: "100%", padding: "10px 14px", border: `1px solid rgba(26,77,46,0.2)`, borderRadius: 7, fontSize: 14, resize: "vertical", boxSizing: "border-box" }} />
                  </div>
                  <HeardAbout/>
                  <button type="submit" style={{ display: "flex", alignItems: "center", gap: 10, backgroundColor: GREEN, color: "white", border: "none", borderRadius: 8, padding: "13px 28px", fontWeight: 700, fontSize: 14, cursor: "pointer", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                    <Send size={16} /> Send Message
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
      <style>{`
        .office-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 16px; }
        .office-card { background: white; border: 1px solid rgba(26,77,46,.14); border-top: 3px solid ${GOLD}; border-radius: 10px; padding: 18px; min-width: 0; }
        .office-card h3 { color: ${GREEN}; font-family: 'Playfair Display', serif; font-size: 19px; font-weight: 700; margin: 2px 0 12px; }
        .office-card__type { color: #6d5417 !important; font-weight: 700; }
        .office-card p { display: flex; gap: 10px; align-items: flex-start; margin: 0 0 9px; color: #444; font-size: 15px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-line; }
        .office-card p svg { flex: 0 0 auto; margin-top: 4px; }
        .office-card small { display: block; color: #666; font-size: 14px; }
        .office-card a { color: ${GREEN}; font-weight: 600; }
        @media (max-width: 900px) { .contact-layout { grid-template-columns: 1fr !important; gap: 32px !important; } }
        @media (max-width: 600px) { .contact-form { padding: 22px 18px !important; } }
      `}</style>
    </div>
  );
}
