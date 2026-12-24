import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { paragraphs } from "../../../backend/lib/siteContent";
import { Target, Eye, Star, Zap } from "lucide-react";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

const goalIcons = [Star, Zap, Target, Eye, Star, Zap];

export function VisionMissionPage() {
  const t = usePageText("vision-mission");
  return (
    <div>
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "About", "Vision and Mission"]} />

      {/* Vision */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "64px 24px 48px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48 }} className="vm-grid">
          <div style={{ backgroundColor: GREEN, borderRadius: 12, padding: "40px 36px", color: "white" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <div style={{ backgroundColor: GOLD, width: 52, height: 52, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Eye size={24} color={GREEN} />
              </div>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, margin: 0 }}>{t.vision_heading}</h2>
            </div>
            {paragraphs(t.vision).map((p, i) => <p key={i} dir="auto" style={{ lineHeight: 1.9, fontSize: 16, color: "rgba(255,255,255,0.92)", marginBottom: 14, whiteSpace: "pre-line" }}>{p}</p>)}
          </div>

          <div style={{ backgroundColor: "#f8f5ef", borderRadius: 12, padding: "40px 36px", border: `1px solid rgba(200,160,74,0.2)` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <div style={{ backgroundColor: GREEN, width: 52, height: 52, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Target size={24} color={GOLD} />
              </div>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, color: GREEN, margin: 0 }}>{t.mission_heading}</h2>
            </div>
            {paragraphs(t.mission).map((p, i) => <p key={i} dir="auto" style={{ lineHeight: 1.9, fontSize: 16, color: "#444", marginBottom: 14, whiteSpace: "pre-line" }}>{p}</p>)}
          </div>
        </div>
      </section>

      {/* Strategic Goals */}
      <section style={{ backgroundColor: "#f8f5ef", padding: "56px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 30, fontWeight: 700 }}>{t.goals_heading}</h2>
            <div style={{ width: 56, height: 3, backgroundColor: GOLD, borderRadius: 2, margin: "12px auto 0" }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }} className="goals-grid">
            {t.goals.map(({ title, text }: any, i: number) => { const Icon = goalIcons[i % goalIcons.length], num = String(i + 1).padStart(2, "0"); return (
              <div key={num} dir="auto" style={{ backgroundColor: "white", borderRadius: 10, padding: "28px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
                <div style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 40, fontWeight: 700, lineHeight: 1, marginBottom: 10, opacity: 0.3 }}>{num}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <Icon size={18} color={GREEN} />
                  <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 17, fontWeight: 700, margin: 0 }}>{title}</h3>
                </div>
                <p style={{ color: "#666", fontSize: 13, lineHeight: 1.8 }}>{text}</p>
              </div>
            ); })}
          </div>
        </div>
      </section>

      {/* Core Values strip */}
      <section style={{ backgroundColor: GREEN, padding: "40px 24px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 26, fontWeight: 700, marginBottom: 24 }}>{t.principles_heading}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            {t.principles.map((v: string) => (
              <span key={v} style={{ backgroundColor: "rgba(255,255,255,0.1)", border: `1px solid rgba(200,160,74,0.4)`, color: "white", padding: "8px 20px", borderRadius: 30, fontSize: 14, fontWeight: 600 }}>{v}</span>
            ))}
          </div>
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) { .vm-grid, .goals-grid { grid-template-columns: 1fr !important; } }
        @media (max-width: 600px) { .goals-grid { grid-template-columns: 1fr !important; } }
      `}</style>
    </div>
  );
}
