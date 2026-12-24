// GOV-03/09/14: once-a-day pop-up for opted-in member birthdays and Condolence / Urgent Notice posts.
// Shows names and posts only — never a date of birth, year or age.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { PublicOffer } from "../../../backend/lib/businessExtras";

type Feed = {
  date: string;
  birthdays: Array<{ name: string; memberNo: string; post: string | null; photo: string | null; card: string | null }>;
  notices: Array<{ id: string; title: string; category: string; date: string }>;
  offers?: PublicOffer[];
};
const GREEN = "#1a4d2e", GOLD = "#c8a45d";
const KEY = "aea_announcement_seen";

function seenToday(date: string) { try { return localStorage.getItem(KEY) === date; } catch { return false; } }
function markSeen(date: string) { try { localStorage.setItem(KEY, date); } catch { /* storage unavailable: show again next visit */ } }

export function AnnouncementPopup() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/__proxy__data-hub__public__announcements")
      .then(r => (r.ok ? r.json() : null))
      .then((d: Feed | null) => {
        if (!live || !d || (!d.birthdays?.length && !d.notices?.length && !d.offers?.length) || seenToday(d.date)) return;
        setFeed(d); setOpen(true);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!open || !feed) return null;
  const close = () => { markSeen(feed.date); setOpen(false); };

  return <div role="dialog" aria-modal="true" aria-labelledby="aea-announce-title" onClick={close}
    style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "grid", placeItems: "center", padding: 16 }}>
    <div onClick={e => e.stopPropagation()} style={{ background: "white", borderRadius: 16, maxWidth: 460, width: "100%", maxHeight: "85vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,.3)", borderTop: `5px solid ${GOLD}` }}>
      <div style={{ padding: "20px 22px 8px", display: "flex", justifyContent: "space-between", alignItems: "start", gap: 10 }}>
        <h2 id="aea-announce-title" style={{ margin: 0, color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 22 }}>Today at Anjuman-e-Araian</h2>
        <button type="button" onClick={close} aria-label="Close" style={{ border: "none", background: "#f3f4f6", borderRadius: 999, width: 40, height: 40, fontSize: 20, cursor: "pointer" }}>×</button>
      </div>
      <div style={{ padding: "8px 22px 22px", display: "grid", gap: 14 }}>
        {feed.notices.map(n => <article key={n.id} style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 14, background: n.category.toLowerCase() === "condolence" ? "#f8fafc" : "#fff8e7" }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: n.category.toLowerCase() === "condolence" ? "#334155" : "#92400e", textTransform: "uppercase", letterSpacing: ".04em" }}>{n.category}</div>
          {n.category.toLowerCase() === "condolence" && <p style={{ margin: "6px 0 2px", fontSize: 15, color: "#334155" }} lang="ar" dir="rtl">إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ</p>}
          <p style={{ margin: "6px 0 10px", fontSize: 17, fontWeight: 700, color: "#111" }}>{n.title}</p>
          <Link to={`/updates/${n.id}`} onClick={close} style={{ color: GREEN, fontWeight: 700, fontSize: 15 }}>Read the full notice →</Link>
        </article>)}
        {feed.birthdays.length > 0 && <section aria-label="Birthdays today">
          <div style={{ fontSize: 13, fontWeight: 800, color: GREEN, textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 8 }}>🎉 Birthday wishes</div>
          <div style={{ display: "grid", gap: 10 }}>{feed.birthdays.map(b => <div key={b.memberNo} style={{ display: "flex", gap: 12, alignItems: "center", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
            {b.photo ? <img src={b.photo} alt="" width={52} height={52} style={{ borderRadius: "50%", objectFit: "cover" }} referrerPolicy="no-referrer" /> : <div aria-hidden style={{ width: 52, height: 52, borderRadius: "50%", background: "#f0f7f3", display: "grid", placeItems: "center", color: GREEN, fontWeight: 800, fontSize: 20 }}>{b.name.slice(0, 1)}</div>}
            <div><div style={{ fontSize: 17, fontWeight: 700 }}>{b.name}</div><div style={{ fontSize: 14, color: "#555" }}>{b.post || "Member"} · Happy Birthday!</div>
              {b.card && <Link to={b.card} onClick={close} style={{ color: GREEN, fontSize: 14, fontWeight: 700 }}>View member card</Link>}</div>
          </div>)}</div>
        </section>}
        {feed.offers && feed.offers.length > 0 && <section aria-label="Business offers" style={{ display: "grid", gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: GREEN, textTransform: "uppercase", letterSpacing: ".04em" }}>Business offers</div>
          {feed.offers.map(o => <Link key={o.code} to={`/offer/${o.code}`} onClick={close} style={{ border: `1px solid ${GOLD}`, background: "#fffaf0", borderRadius: 12, padding: 14, textDecoration: "none", color: "#26332b", fontSize: 16, lineHeight: 1.5 }}><strong style={{ color: GREEN, fontSize: 19 }}>{o.discount}</strong><br />{o.title}, {o.business.name}</Link>)}
        </section>}
        <button type="button" onClick={close} style={{ background: GREEN, color: "white", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 16, fontWeight: 700, minHeight: 48, cursor: "pointer" }}>Close</button>
      </div>
    </div>
  </div>;
}
