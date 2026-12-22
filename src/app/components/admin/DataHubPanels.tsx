// GOV-03/04/14: Executive Dues Register and Data Health. Both read the single member record;
// nothing here edits data. Fixes happen in Member Center (audited) or Finance (receipts).
import { useEffect, useMemo, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { smartSearchMatch } from "../../lib/smartSearch";

const GREEN = "#194b35";
const GOLD = "#b8862f";

type DuesRow = {
  memberId: string; memberNo: string; fullName: string; membershipLabel: string; posts: string[]; listedBecause: string;
  paid: number; due: number; balance: number; status: "paid" | "partial" | "pending" | "advance"; arrears: number; totalOutstanding: number;
  byYear: Record<string, number>; meetingsAttended: number; attendanceMet: boolean; receipts: string[];
  executiveStanding: "active" | "fee_pending" | "attendance_short";
};
type DuesResponse = {
  summary: { year: number; startYear: number; fee: number; requiredMeetings: number; members: number; paid: number; partial: number; pending: number;
    collected: number; outstandingThisYear: number; arrears: number; attendanceShort: number; activeStanding: number };
  years: number[]; rows: DuesRow[]; feeHead: string;
};

const rs = (n: number) => "Rs " + Math.round(n || 0).toLocaleString("en-PK");
const STATUS: Record<DuesRow["status"], { label: string; bg: string; fg: string }> = {
  paid: { label: "Paid", bg: "#e7f5ec", fg: "#166534" }, advance: { label: "Paid (extra)", bg: "#e7f5ec", fg: "#166534" },
  partial: { label: "Partial", bg: "#fff7e6", fg: "#92400e" }, pending: { label: "Pending", bg: "#fdecec", fg: "#991b1b" },
};
const STANDING: Record<DuesRow["executiveStanding"], string> = {
  active: "Executive Member (fee + attendance met)", fee_pending: "Fee pending", attendance_short: "Fee paid · attendance short",
};

const panel: React.CSSProperties = { background: "white", borderRadius: 14, padding: 18, boxShadow: "0 1px 3px rgba(0,0,0,.06)" };
const pill = (bg: string, fg: string): React.CSSProperties => ({ background: bg, color: fg, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" });
const control: React.CSSProperties = { padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15, minHeight: 44 };
const button = (primary = false): React.CSSProperties => ({ ...control, background: primary ? GREEN : "white", color: primary ? "white" : GREEN, fontWeight: 700, cursor: "pointer", border: primary ? "none" : "1px solid " + GREEN });

export function ExecutiveDuesPanel() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [startYear, setStartYear] = useState(Math.min(thisYear, 2026));
  const [filter, setFilter] = useState<"all" | "pending" | "partial" | "paid" | "attendance">("all");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<DuesResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true; setLoading(true); setError("");
    apiClient<DuesResponse>(`/data-hub/executive-dues?year=${year}&startYear=${startYear}`)
      .then(d => { if (live) setData(d); }).catch(e => { if (live) setError(e?.message || "Could not load the register."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [year, startYear]);

  const rows = useMemo(() => (data?.rows || []).filter(r => {
    if (filter === "pending" && r.status !== "pending") return false;
    if (filter === "partial" && r.status !== "partial") return false;
    if (filter === "paid" && !(r.status === "paid" || r.status === "advance")) return false;
    if (filter === "attendance" && r.attendanceMet) return false;
    const q = search.trim().toLowerCase();
    return !q || smartSearchMatch([r.fullName, r.memberNo, ...r.posts], q);
  }), [data, filter, search]);

  async function downloadCsv() {
    try {
      const text = await apiClient<string>(`/data-hub/executive-dues.csv?year=${year}&startYear=${startYear}`);
      const url = URL.createObjectURL(new Blob([typeof text === "string" ? text : JSON.stringify(text)], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = `Executive-Dues-${year}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: any) { setError(e?.message || "Download failed."); }
  }

  const years = Array.from({ length: thisYear - 2019 + 2 }, (_, i) => 2020 + i);
  const s = data?.summary;
  return <section style={panel} aria-label="Executive Dues Register">
    <h2 style={{ color: GREEN, margin: "0 0 4px", fontSize: 22 }}>Executive Dues Register</h2>
    <p style={{ color: "#555", margin: "0 0 14px", fontSize: 14, lineHeight: 1.6 }}>
      Year {year} (January–December). Fee {s ? rs(s.fee) : "…"} per year from Finance head “{data?.feeHead || "Executive Committee Annual Contribution"}”.
      Executive standing needs the year's fee paid and at least {s?.requiredMeetings ?? 3} meetings attended.
      Payments come only from posted Finance receipts — record a missing payment (or an old year's arrears) in Finance with the correct date.
    </p>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
      <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: GREEN }}>Year<select style={control} value={year} onChange={e => setYear(Number(e.target.value))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: GREEN }}>Count arrears from<select style={control} value={startYear} onChange={e => setStartYear(Number(e.target.value))}>{years.filter(y => y <= year).map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: GREEN }}>Show<select style={control} value={filter} onChange={e => setFilter(e.target.value as any)}>
        <option value="all">Everyone</option><option value="pending">Not paid</option><option value="partial">Partly paid</option><option value="paid">Fully paid</option><option value="attendance">Attendance short</option></select></label>
      <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: GREEN, flex: "1 1 200px" }}>Search<input style={control} value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, member no or post" /></label>
      <button type="button" onClick={downloadCsv} style={{ ...button(true), alignSelf: "end" }}>Download Excel (CSV)</button>
    </div>
    {error && <p role="alert" style={{ color: "#991b1b" }}>{error}</p>}
    {loading && <p>Loading…</p>}
    {s && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginBottom: 16 }}>
      {[["Executive body", String(s.members)], ["Fully paid", String(s.paid)], ["Partly paid", String(s.partial)], ["Not paid", String(s.pending)],
        ["Collected " + s.year, rs(s.collected)], ["Outstanding " + s.year, rs(s.outstandingThisYear)], ["Earlier arrears", rs(s.arrears)], ["Attendance short", String(s.attendanceShort)]]
        .map(([k, v]) => <div key={k} style={{ border: "1px solid #eee", borderRadius: 10, padding: 12 }}><div style={{ fontSize: 13, color: "#666" }}>{k}</div><div style={{ fontSize: 20, fontWeight: 800, color: GREEN }}>{v}</div></div>)}
    </div>}
    <div style={{ display: "grid", gap: 10 }}>
      {rows.map(r => <article key={r.memberId} style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 14, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
          <div><strong style={{ fontSize: 17, color: "#111" }}>{r.fullName}</strong> <span style={{ color: "#666", fontSize: 13 }}>{r.memberNo} · {r.membershipLabel}</span></div>
          <span style={pill(STATUS[r.status].bg, STATUS[r.status].fg)}>{STATUS[r.status].label}</span>
        </div>
        <div style={{ fontSize: 14, color: "#444" }}>{r.posts.length ? r.posts.join(" · ") : "No active post"} <span style={{ color: "#888" }}>({r.listedBecause})</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8, fontSize: 14 }}>
          <div>Paid {data!.summary.year}: <strong>{rs(r.paid)}</strong></div>
          <div>Balance: <strong style={{ color: r.balance ? "#991b1b" : "#166534" }}>{rs(r.balance)}</strong></div>
          <div>Earlier arrears: <strong style={{ color: r.arrears ? "#991b1b" : "#166534" }}>{rs(r.arrears)}</strong></div>
          <div>Meetings: <strong style={{ color: r.attendanceMet ? "#166534" : GOLD }}>{r.meetingsAttended}/{data!.summary.requiredMeetings}</strong></div>
        </div>
        {data!.years.length > 1 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 12 }}>{data!.years.map(y => <span key={y} style={pill((r.byYear[y] || 0) >= r.due ? "#e7f5ec" : (r.byYear[y] || 0) > 0 ? "#fff7e6" : "#f3f4f6", "#333")}>{y}: {rs(r.byYear[y] || 0)}</span>)}</div>}
        <div style={{ fontSize: 13, color: r.executiveStanding === "active" ? "#166534" : "#92400e", fontWeight: 700 }}>{STANDING[r.executiveStanding]}{r.receipts.length ? " · Receipts: " + r.receipts.join(", ") : ""}</div>
      </article>)}
      {data && !rows.length && <p style={{ color: "#666" }}>No members match this view.</p>}
    </div>
  </section>;
}

type Check = { key: string; title: string; fix: string; severity: "high" | "medium" | "low"; count: number; items: Array<{ memberNo: string; fullName: string; detail: string }> };

export function DataHealthPanel({ onOpenMember }: { onOpenMember?: (memberNo: string) => void }) {
  const [data, setData] = useState<{ generatedAt: string; totalActive: number; checks: Check[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = () => { setError(""); apiClient<typeof data>("/data-hub/health").then(setData).catch(e => setError(e?.message || "Could not run the checks.")); };
  useEffect(load, []);
  const colour = { high: "#991b1b", medium: "#92400e", low: "#1e40af" } as const;
  return <section style={panel} aria-label="Data Health">
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <h2 style={{ color: GREEN, margin: 0, fontSize: 22 }}>Data Health</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={load} style={button()}>Run checks again</button>
        <button type="button" style={button(true)} onClick={async () => {
          setError("");
          try {
            const text = await apiClient<string>("/data-hub/complete-file.csv");
            const url = URL.createObjectURL(new Blob([typeof text === "string" ? text : JSON.stringify(text)], { type: "text/csv;charset=utf-8" }));
            const a = document.createElement("a"); a.href = url; a.download = `Anjuman-Complete-Member-Data-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          } catch (e: any) { setError(e?.message || "Download failed (Super Admin only)."); }
        }}>Download complete data file (Excel)</button>
      </div>
    </div>
    <p style={{ color: "#555", fontSize: 14, lineHeight: 1.6 }}>Every member has one record. These checks list records that disagree, with the fix for each. Nothing is changed here; open the member to correct it, and the change shows on the card, directory, exports and Finance.</p>
    {error && <p role="alert" style={{ color: "#991b1b" }}>{error}</p>}
    {data && <p style={{ fontSize: 13, color: "#666" }}>{data.totalActive} active records checked · {new Date(data.generatedAt).toLocaleString("en-GB")}</p>}
    <div style={{ display: "grid", gap: 10 }}>
      {data?.checks.map(c => <article key={c.key} style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 14 }}>
        <button type="button" onClick={() => setOpen(open === c.key ? null : c.key)} aria-expanded={open === c.key}
          style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 8, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left", fontSize: 16, minHeight: 44, alignItems: "center" }}>
          <strong style={{ color: c.count ? colour[c.severity] : "#166534" }}>{c.count ? "⚠ " : "✓ "}{c.title}</strong>
          <span style={pill(c.count ? "#fdecec" : "#e7f5ec", c.count ? colour[c.severity] : "#166534")}>{c.count}</span>
        </button>
        {open === c.key && <div style={{ marginTop: 10 }}>
          <p style={{ fontSize: 14, color: "#333", background: "#f8f5ef", borderRadius: 8, padding: 10 }}><strong>How to fix:</strong> {c.fix}</p>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
            {c.items.slice(0, 200).map((i, n) => <li key={c.key + n} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", borderBottom: "1px solid #f1f1f1", paddingBottom: 6, fontSize: 14 }}>
              <span><strong>{i.fullName}</strong> <span style={{ color: "#666" }}>{i.memberNo}</span><br /><span style={{ color: "#555" }}>{i.detail}</span></span>
              {onOpenMember && <button type="button" onClick={() => onOpenMember(i.memberNo)} style={{ ...button(), padding: "6px 12px", minHeight: 36, fontSize: 13 }}>Open</button>}
            </li>)}
          </ul>
        </div>}
      </article>)}
    </div>
  </section>;
}
