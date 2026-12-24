import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { paragraphs } from "../../../backend/lib/siteContent";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

export function LegalPolicyPage({ type }: { type: "privacy" | "terms" | "cookies" | "payments" | "disclaimer" }) {
  const policy = usePageText(type);
  return <div>
    <PageHeader title={policy.title} subtitle={policy.subtitle} breadcrumb={["Home", policy.title]} />
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "44px 24px 70px" }}>
      <article style={{ background: "white", border: "1px solid #e8e2d9", borderRadius: 16, padding: "34px 36px", boxShadow: "0 8px 30px rgba(26,77,46,.06)" }}>
        <div style={{ borderLeft: `4px solid ${GOLD}`, paddingLeft: 16, marginBottom: 28 }}>
          <p style={{ margin: 0, color: "#4f5d55", lineHeight: 1.75, fontSize: 14 }}>{policy.intro}</p>
          <div style={{ marginTop: 8, color: "#8a8f8b", fontSize: 11 }}>Last updated: {policy.updated}</div>
        </div>
        {policy.sections.map((section: { title: string; text: string }, i: number) => <section key={i} dir="auto" style={{ marginTop: 26 }}>
          <h2 style={{ margin: "0 0 8px", color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 20 }}>{section.title}</h2>
          <div style={{ color: "#56625b", fontSize: 13.5, lineHeight: 1.8 }}>{paragraphs(section.text).map((p, n) => <p key={n} style={{ whiteSpace: "pre-line" }}>{p}</p>)}</div>
        </section>)}
        <div style={{ marginTop: 34, paddingTop: 20, borderTop: "1px solid #eee7dc", color: "#657168", fontSize: 12.5, lineHeight: 1.75 }}>
          Questions about this policy can be submitted through the <Link to="/contact" style={{ color: GREEN, fontWeight: 800 }}>official Contact page</Link>.
        </div>
      </article>
    </main>
  </div>;
}
