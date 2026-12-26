// GOV-05/09: the master copy for the Super Admin: every member and every account entry, joined by the member code.
import { useState } from "react";
import { apiClient } from "../../lib/apiClient";
const GREEN = "#1a4d2e";
const FILES = [
  { path: "/data-hub/complete-file.csv", name: "Anjuman-All-Members", title: "All members", text: "One line for each member: codes, contacts, family, category, payments, posts, business, matrimonial and how they heard about us." },
  { path: "/data-hub/accounts-file.csv", name: "Anjuman-Accounts", title: "All accounts", text: "One line for each payment, with the same member code." },
];
export function MasterFiles() {
  const [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const get = async (f: (typeof FILES)[number]) => { setBusy(f.path); setNote("");
    try { const text = await apiClient<string>(f.path, { cache: "no-store" }); if (typeof text !== "string") throw new Error("The file could not be made."); const url = URL.createObjectURL(new Blob([text.startsWith("\ufeff") ? text : "\ufeff" + text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a"); a.href = url; a.download = `${f.name}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); setNote(`${f.title}: saved in your downloads.`); }
    catch (e: any) { setNote(e?.message || "The file could not be saved. Please try again."); } finally { setBusy(""); } };
  return <section aria-labelledby="master-title" style={{ background: "white", borderRadius: 12, padding: 18, border: "1px solid #dfe6e1", marginBottom: 22, color: "#26332b", fontSize: 16 }}>
    <h2 id="master-title" style={{ color: GREEN, fontSize: 20, margin: "0 0 4px" }}>Master copy (CSV) · مکمل ریکارڈ</h2>
    <p style={{ margin: "0 0 14px", fontSize: 15 }}>Save a copy every week. Both files open in Excel. They hold CNIC and phone numbers, so keep them private.</p>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,280px),1fr))", gap: 16 }}>{FILES.map((f) => <div key={f.path} style={{ display: "flex", flexDirection: "column", gap: 10, justifyContent: "space-between", borderTop: "1px solid #dfe6e1", paddingTop: 12 }}><p style={{ margin: 0, fontSize: 15 }}><strong style={{ fontSize: 17 }}>{f.title}</strong><br />{f.text}</p>
      <button type="button" disabled={Boolean(busy)} onClick={() => void get(f)} style={{ minHeight: 46, padding: "0 18px", borderRadius: 8, border: 0, background: GREEN, color: "white", font: "inherit", fontWeight: 700, fontSize: 16, cursor: "pointer" }}>{busy === f.path ? "Making the file…" : `Download: ${f.title}`}</button></div>)}</div>
    <p role="status" style={{ margin: note ? "12px 0 0" : 0, fontWeight: 700, color: GREEN }}>{note}</p>
  </section>;
}
