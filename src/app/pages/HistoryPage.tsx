import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

type Entry = { year: string; title: string; text: string };

export function HistoryPage() {
  const t = usePageText("history");
  return (
    <div>
      <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "About", "History"]} />

      <section style={{ maxWidth: 900, margin: "0 auto", padding: "64px 24px" }}>
        <p dir="auto" style={{ color: "#555", fontSize: 16, lineHeight: 1.9, textAlign: "center", marginBottom: 56, whiteSpace: "pre-line" }}>{t.intro}</p>

        <div style={{ position: "relative" }}>
          {/* Centre line */}
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 3, backgroundColor: `rgba(26,77,46,0.12)`, transform: "translateX(-50%)" }} className="timeline-line" />

          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            {(t.timeline as Entry[]).map((item, i) => {
              const isLeft = i % 2 === 0;
              return (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 60px 1fr", alignItems: "start", marginBottom: 32 }} className="timeline-row">
                  {/* Left content */}
                  <div className={isLeft ? "timeline-side" : "timeline-empty"} style={{ paddingRight: 32, textAlign: "right", paddingTop: 4, visibility: isLeft ? "visible" : "hidden" }}>
                    {isLeft && <TimelineCard item={item} />}
                  </div>
                  {/* Centre dot */}
                  <div className="timeline-dot" style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 6 }}>
                    <div style={{ width: 18, height: 18, borderRadius: "50%", backgroundColor: GOLD, border: `3px solid white`, boxShadow: `0 0 0 3px ${GREEN}`, zIndex: 1 }} />
                  </div>
                  {/* Right content */}
                  <div className={isLeft ? "timeline-empty" : "timeline-side"} style={{ paddingLeft: 32, paddingTop: 4, visibility: isLeft ? "hidden" : "visible" }}>
                    {!isLeft && <TimelineCard item={item} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <style>{`
        @media (max-width: 700px) {
          .timeline-line { left: 13px !important; }
          .timeline-row { grid-template-columns: 28px minmax(0, 1fr) !important; margin-bottom: 18px !important; }
          .timeline-dot { grid-column: 1; grid-row: 1; }
          .timeline-side { grid-column: 2; grid-row: 1; padding: 0 0 0 14px !important; }
          .timeline-empty { display: none; }
        }
      `}</style>
    </div>
  );
}

function TimelineCard({ item }: { item: Entry }) {
  return (
    <div dir="auto" style={{ backgroundColor: "white", border: `1px solid rgba(26,77,46,0.1)`, borderRadius: 10, padding: "18px 20px", boxShadow: "0 2px 12px rgba(0,0,0,0.05)", textAlign: "start" }}>
      <div style={{ color: GOLD, fontFamily: "'Playfair Display', serif", fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{item.year}</div>
      <div style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{item.title}</div>
      <p style={{ color: "#555", fontSize: 14, lineHeight: 1.75, margin: 0, whiteSpace: "pre-line" }}>{item.text}</p>
    </div>
  );
}
