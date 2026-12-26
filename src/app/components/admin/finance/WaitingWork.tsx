// GOV-02/04/14: the first thing in Finance: what waits, by part of the Anjuman. Slips to check are separate from money that has not come yet.
import { C, rupees, type Overview } from "./shared";

export type Area = Overview["waiting"][number]["key"];
export const AREAS: Record<Area, { name: string; ur: string }> = {
  matrimonial: { name: "Matrimonial", ur: "رشتہ سروس" }, business: { name: "Business", ur: "بزنس" }, membership: { name: "Membership", ur: "ممبرشپ" }, overseas: { name: "Overseas membership", ur: "اوورسیز ممبرشپ" }, other: { name: "Other money", ur: "دیگر رقوم" },
};
/** The same rule for the list of slips and the counts from the server. */
export const areaOf = (p: { sourceType: string; category: string; currency?: string | null }): Area => p.sourceType === "matrimonial" || p.sourceType === "business" ? p.sourceType : p.sourceType === "membership" ? (/overseas/i.test(p.category) || !["", "PKR"].includes(String(p.currency || "").toUpperCase()) ? "overseas" : "membership") : "other";
const money = (r: Overview["waiting"][number]) => [r.slips.rupees > 0 && rupees(r.slips.rupees), r.slips.dollars > 0 && `$${r.slips.dollars.toLocaleString("en-US")}`].filter(Boolean).join(" + ");

export function WaitingWork({ rows, onSlips, onUnpaid }: { rows: Overview["waiting"]; onSlips: (area: Area) => void; onUnpaid: (area: Area) => void }) {
  const slips = rows.reduce((n, r) => n + r.slips.count, 0);
  return <section className="fin-card" aria-label="What is waiting" style={{ marginBottom: 16 }}>
    <p role="status" style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700 }}>{slips ? `${slips} payment ${slips === 1 ? "slip is" : "slips are"} waiting for your approval.` : "No payment slip is waiting. · کوئی رسید باقی نہیں۔"}</p>
    <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))" }}>{rows.map((r) => { const a = AREAS[r.key]; return <article key={r.key} aria-label={a.name} style={{ border: `1px solid ${r.slips.count ? C.gold : C.line}`, background: r.slips.count ? "#fffaf0" : "#fff", borderRadius: 12, padding: 14, display: "grid", gap: 10, alignContent: "start" }}>
      <strong style={{ color: C.green, fontSize: 17 }}>{a.name} <span lang="ur" style={{ fontWeight: 400, color: C.muted }}>· {a.ur}</span></strong>
      <div><span style={{ fontSize: 28, fontWeight: 700, color: r.slips.count ? "#8a4b00" : C.green }}>{r.slips.count}</span> <span>{r.slips.count === 1 ? "slip" : "slips"} to approve</span>{money(r) && <div style={{ fontWeight: 700 }}>{money(r)}</div>}</div>
      {r.slips.count > 0 && <button type="button" className="fin-btn fin-main" onClick={() => onSlips(r.key)}>Check and approve</button>}
      {r.unpaid && r.unpaid.count > 0 && <button type="button" className="fin-btn" style={{ height: "auto", whiteSpace: "normal", textAlign: "left" }} onClick={() => onUnpaid(r.key)}>{r.unpaid.count} without a {r.key === "matrimonial" ? "full payment" : "payment record"}{r.unpaid.rupees > 0 ? `, ${rupees(r.unpaid.rupees)} left` : ""}</button>}
    </article>; })}</div>
  </section>;
}
