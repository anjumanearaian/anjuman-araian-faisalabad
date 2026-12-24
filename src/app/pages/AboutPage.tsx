import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { paragraphs } from "../../../backend/lib/siteContent";
import { CheckCircle, Users, Heart, BookOpen, Globe } from "lucide-react";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

const pillarIcons = [Users, Heart, BookOpen, Globe];

export function AboutPage() {
  const t = usePageText("about");
  return (
    <div>
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "About Us"]} />

      {/* Intro */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "56px 24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48, alignItems: "center" }} className="about-grid">
          <div>
            <p style={{ color: GOLD, fontFamily: "'Poppins', sans-serif", fontSize: 13, letterSpacing: "0.1em", fontWeight: 700, textTransform: "uppercase", marginBottom: 10 }} dir="auto">{t.eyebrow}</p>
            <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 32, fontWeight: 700, lineHeight: 1.3, marginBottom: 20 }} dir="auto">{t.heading}</h2>
            {paragraphs(t.body).map((p, i) => <p key={i} dir="auto" style={{ color: "#444", lineHeight: 1.9, fontSize: 16, marginBottom: 16, whiteSpace: "pre-line" }}>{p}</p>)}
          </div>
          {t.image && <div className="about-photo" style={{ position: "relative" }}>
            <img
              src={t.image}
              alt={t.heading}
              style={{ width: "100%", borderRadius: 10, objectFit: "cover", height: 420, display: "block" }}
            />
            {t.badge_value && <div className="about-badge" style={{
              position: "absolute", bottom: -20, left: -20,
              backgroundColor: GREEN, borderRadius: 10, padding: "20px 28px",
              boxShadow: "0 8px 30px rgba(0,0,0,0.2)"
            }}>
              <div style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 700, lineHeight: 1 }}>{t.badge_value}</div>
              <div style={{ color: "white", fontSize: 13, fontFamily: "'Poppins', sans-serif" }}>{t.badge_label}</div>
            </div>}
          </div>}
        </div>
      </section>

      {/* Pillars */}
      <section style={{ backgroundColor: "#f8f5ef", padding: "56px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 30, fontWeight: 700 }}>{t.pillars_heading}</h2>
            <div style={{ width: 56, height: 3, backgroundColor: GOLD, borderRadius: 2, margin: "12px auto 0" }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }} className="pillars-grid">
            {t.pillars.map(({ title, text }: any, i: number) => { const Icon = pillarIcons[i % pillarIcons.length]; return (
              <div key={i} dir="auto" style={{ backgroundColor: "white", borderRadius: 10, padding: 28, textAlign: "center", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", borderTop: `4px solid ${GOLD}` }}>
                <div style={{ backgroundColor: GREEN, width: 56, height: 56, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  <Icon size={24} color={GOLD} />
                </div>
                <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 18, fontWeight: 700, marginBottom: 10 }}>{title}</h3>
                <p style={{ color: "#666", fontSize: 13, lineHeight: 1.8 }}>{text}</p>
              </div>
            ); })}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section style={{ backgroundColor: GREEN, padding: "48px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24, textAlign: "center" }} className="stats-grid">
          {t.stats.map((s: any, i: number) => (
            <div key={i} dir="auto">
              <div style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 36, fontWeight: 700 }}>{s.value}</div>
              <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 14, marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Values */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "56px 24px" }}>
        <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, marginBottom: 28 }}>{t.values_heading}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="values-grid">
          {t.values.map((v: string) => (
            <div key={v} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <CheckCircle size={18} color={GOLD} style={{ flexShrink: 0, marginTop: 2 }} />
              <span dir="auto" style={{ color: "#444", fontSize: 15, lineHeight: 1.7 }}>{v}</span>
            </div>
          ))}
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) {
          .about-grid, .pillars-grid, .stats-grid { grid-template-columns: 1fr 1fr !important; }
        }
        @media (max-width: 600px) {
          .about-grid, .values-grid, .pillars-grid { grid-template-columns: 1fr !important; }
          .stats-grid { grid-template-columns: 1fr 1fr !important; }
          .about-photo img { height: 260px !important; }
          .about-badge { left: 12px !important; bottom: -16px !important; padding: 14px 20px !important; }
        }
      `}</style>
    </div>
  );
}
