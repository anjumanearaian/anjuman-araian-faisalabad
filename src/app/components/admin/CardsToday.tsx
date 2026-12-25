// GOV-03/14: today's birthdays and notices for the office: make a card, save it, send it to the group.
import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { downloadPicture, drawBirthday, drawNotice, sendPicture } from "../../lib/greetingImage";

type Person = { name: string; memberNo: string; photo: string | null; post: string | null; hasEmail: boolean; announce: boolean; mailed: boolean; inDays: number };
type Notice = { id: string; title: string; category: string; date: string };
const GREEN = "#1a4d2e", btn = { minHeight: 46, padding: "0 18px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, font: "inherit", fontWeight: 700, fontSize: 16, cursor: "pointer" } as const;
const when = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);

export function CardsToday({ children = [] }: { children?: string[] }) {
  const [people, setPeople] = useState<Person[] | null>(null), [missing, setMissing] = useState(0), [notices, setNotices] = useState<Notice[]>([]), [error, setError] = useState("");
  const [card, setCard] = useState<{ canvas: HTMLCanvasElement; url: string; file: string; title: string; key: string } | null>(null), [note, setNote] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => { let live = true;
    apiClient<{ birthdays: Person[]; missing: number }>("/data-hub/cards-today", { cache: "no-store" }).then((r) => { if (live) { setPeople(r.birthdays); setMissing(r.missing); } }).catch((e) => { if (live) setError(e?.message || "The birthdays could not be loaded."); });
    apiClient<{ notices: Notice[] }>("/data-hub/public/announcements").then((r) => { if (live) setNotices(r.notices || []); }).catch(() => {});
    return () => { live = false; }; }, []);
  const make = async (key: string, title: string, draw: () => Promise<HTMLCanvasElement>) => { setBusy(key); setNote(""); setError(""); try { const canvas = await draw(); setCard({ canvas, key, title, url: canvas.toDataURL("image/jpeg", 0.85), file: `${title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.jpg` }); } catch (e: any) { setError(e?.message || "The card could not be made."); } finally { setBusy(""); } };
  const preview = (key: string) => card?.key === key && <div style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 18, alignItems: "flex-start", marginTop: 12 }}>
    <img src={card.url} alt={`Card: ${card.title}`} style={{ width: "min(100%,300px)", borderRadius: 10, border: "1px solid #cfd9d2" }} />
    <div style={{ display: "grid", gap: 10, flex: "1 1 220px" }}>
      <button type="button" style={{ ...btn, background: "#15803d", borderColor: "#15803d", color: "white" }} onClick={() => void sendPicture(card.canvas, card.file).then((r) => setNote(r === "saved" ? "The card is in your downloads. In WhatsApp, open your group and add this picture." : "")).catch((e) => setNote(e.message))}>Send to WhatsApp group</button>
      <button type="button" style={btn} onClick={() => void downloadPicture(card.canvas, card.file).then(() => setNote("The card is in your downloads."))}>Save card</button>
      <button type="button" style={{ ...btn, borderColor: "transparent" }} onClick={() => setCard(null)}>Close</button>
      <p role="status" style={{ margin: 0, fontSize: 15 }}>{note}</p></div></div>;
  const row = { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "12px 0", borderTop: "1px solid #e6ece8" } as const;
  return <section aria-labelledby="cards-title" style={{ background: "white", borderRadius: 12, padding: 18, border: "1px solid #dfe6e1", marginBottom: 22, color: "#26332b", fontSize: 16 }}>
    <h2 id="cards-title" style={{ color: GREEN, fontSize: 20, margin: "0 0 10px" }}>Birthdays and cards · سالگرہ اور کارڈ</h2>
    {error && <p role="alert" style={{ color: "#912018" }}>{error}</p>}
    {!people && !error && <p role="status">Loading birthdays…</p>}
    {people && !people.length && <p style={{ margin: "0 0 8px" }}>No member has a birthday today or in the next 7 days.</p>}
    {people?.map((p) => <div key={p.memberNo} style={row}><div style={{ flex: "1 1 240px", minWidth: 0 }}><strong style={{ fontSize: 17 }}>{p.name}</strong> <span style={{ color: p.inDays ? "#4a584f" : "#8a4b00", fontWeight: 700 }}>{when(p.inDays)}</span><br /><span style={{ fontSize: 15, color: "#4a584f" }}>{p.post || "Member"}, {p.memberNo}. {p.mailed ? "Greeting email sent." : !p.hasEmail ? "No email address saved." : p.inDays ? "The greeting email goes by itself that morning." : "Greeting email not sent yet."}{!p.announce && " Ask before you post it: this member has not agreed to a public greeting."}</span></div>
      <button type="button" style={btn} disabled={busy === p.memberNo} onClick={() => void make(p.memberNo, `Birthday ${p.name}`, () => drawBirthday(p))}>{busy === p.memberNo ? "Making…" : "Make card"}</button>{preview(p.memberNo)}</div>)}
    {children.length > 0 && <p style={{ margin: "10px 0 0", fontSize: 15 }}><strong>Children today:</strong> {children.join(", ")}. The family gets an email.</p>}
    {notices.map((x) => <div key={x.id} style={row}><div style={{ flex: "1 1 240px", minWidth: 0 }}><strong style={{ fontSize: 17 }} dir="auto">{x.title}</strong><br /><span style={{ fontSize: 15, color: "#4a584f" }}>{x.category}</span></div>
      <button type="button" style={btn} disabled={busy === x.id} onClick={() => void make(x.id, x.title, () => drawNotice({ title: x.title, label: x.category, date: new Date(x.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) }))}>{busy === x.id ? "Making…" : "Make card"}</button>{preview(x.id)}</div>)}
    {missing > 0 && <p style={{ margin: "12px 0 0", fontSize: 15, color: "#4a584f" }}>{missing} approved members have no date of birth in their record, so their birthday cannot show here.</p>}
  </section>;
}
