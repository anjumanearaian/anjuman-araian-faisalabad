import { PageHeader } from "../components/PageHeader";
import { FileText, Download, BookOpen, Shield, Scale } from "lucide-react";
import { getSiteSettings } from "../lib/settingsStore";
import { usePageText } from "../lib/siteContentStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

export function ConstitutionPage() {
  const t = usePageText("constitution");
  const settings = getSiteSettings();

  const handleDownload = (pdfUrl?: string, filename = "document.pdf") => {
    if (!pdfUrl) {
      alert("No PDF has been uploaded yet by the administrator.");
      return;
    }
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div>
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "About", "Constitution"]} />

      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "56px 24px" }}>
        {/* Download cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 24, marginBottom: 56 }} className="doc-grid">
          {[
            { icon: FileText, url: settings.constitutionPdfUrl, filename: "Anjuman_Constitution.pdf" },
            { icon: BookOpen, url: settings.memorandumPdfUrl, filename: "Anjuman_Memorandum.pdf" },
            { icon: Shield, url: settings.rulesPdfUrl, filename: "Anjuman_Rules.pdf" },
          ].map((card, i) => ({ ...card, ...t.documents[i] })).map(({ icon: Icon, title, text, language, url, filename }) => (
            <div key={filename} dir="auto" style={{ backgroundColor: "#f8f5ef", borderRadius: 12, padding: 28, border: `1px solid rgba(200,160,74,0.25)`, textAlign: "center" }}>
              <div style={{ backgroundColor: GREEN, width: 60, height: 60, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                <Icon size={26} color={GOLD} />
              </div>
              <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 17, fontWeight: 700, marginBottom: 10, lineHeight: 1.4 }}>{title}</h3>
              <p style={{ color: "#666", fontSize: 13, lineHeight: 1.7, marginBottom: 12 }}>{text}</p>
              <div style={{ display: "flex", justifyContent: "center", gap: 12, marginBottom: 18, fontSize: 12, color: "#888" }}>
                {language && <span>{language}</span>}
                {url && <span style={{ color: "#15803d", fontWeight: "bold" }}>✓ Available</span>}
              </div>
              <button
                style={{ display: "flex", alignItems: "center", gap: 8, backgroundColor: url ? GREEN : "#9ca3af", color: "white", border: "none", borderRadius: 6, padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: url ? "pointer" : "not-allowed", margin: "0 auto", letterSpacing: "0.05em" }}
                onClick={() => handleDownload(url, filename)}
                disabled={!url}
              >
                <Download size={15} /> {url ? "Download PDF" : "Not Uploaded"}
              </button>
            </div>
          ))}
        </div>

        {/* Chapter overview */}
        <div style={{ marginBottom: 48 }}>
          <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, marginBottom: 8 }}>{t.chapters_heading}</h2>
          <div style={{ width: 56, height: 3, backgroundColor: GOLD, borderRadius: 2, marginBottom: 32 }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="chapters-grid">
            {t.chapters.map((ch: any, i: number) => (
              <div key={i} dir="auto" style={{ display: "flex", gap: 16, padding: "16px 20px", backgroundColor: "white", borderRadius: 8, border: `1px solid rgba(26,77,46,0.08)`, boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
                <div style={{ minWidth: 44, height: 44, borderRadius: "50%", backgroundColor: GREEN, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 16, fontWeight: 700 }}>{ch.number}</span>
                </div>
                <div>
                  <p style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{ch.title}</p>
                  <p style={{ color: "#666", fontSize: 13, lineHeight: 1.7 }}>{ch.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Viewer placeholder */}
        <div style={{ backgroundColor: "#f0f4f1", borderRadius: 12, padding: "40px 24px", textAlign: "center", border: `2px dashed rgba(26,77,46,0.2)` }}>
          <Scale size={40} color={GREEN} style={{ margin: "0 auto 16px" }} />
          <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, marginBottom: 10 }}>Online PDF Viewer</h3>
          <p style={{ color: "#666", fontSize: 14, lineHeight: 1.8, maxWidth: 480, margin: "0 auto 20px" }}>
            {settings.constitutionPdfUrl 
              ? "Read and navigate the official constitution online directly in your browser below."
              : "The Anjuman office has not published the constitution here yet."}
          </p>
          {settings.constitutionPdfUrl ? (
            <iframe 
              src={settings.constitutionPdfUrl} 
              style={{ width: "100%", height: 600, border: "none", borderRadius: 8, marginTop: 12, backgroundColor: "white" }} 
              title="Constitution PDF Viewer"
            />
          ) : null}
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) { .doc-grid { grid-template-columns: 1fr !important; } .chapters-grid { grid-template-columns: 1fr !important; } }
      `}</style>
    </div>
  );
}
