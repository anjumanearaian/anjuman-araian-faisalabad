// GOV-03/05/09/14: where the shop checks a coupon number and closes it. The office uses the same screen in Admin.
import { useCallback, useEffect, useState } from "react";
import { readSerial, type CouponDesk as Desk, type TicketView } from "../../../../backend/lib/couponTypes";
import { deskClose, deskGive, deskLook, fetchDesk, type DeskSide } from "../../lib/couponStore";
import { offerDay } from "../Offers";
import { CouponResult, usedText } from "./CouponResult";
import "../../../styles/member-self-service.css";
import "../../../styles/coupons.css";

export function CouponDesk({ businessId, side }: { businessId: string; side: DeskSide }) {
  const [desk, setDesk] = useState<Desk | null>(null), [typed, setTyped] = useState(""), [who, setWho] = useState(""), [code, setCode] = useState(""), [found, setFound] = useState<{ t: TicketView; closed?: boolean } | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [only, setOnly] = useState<"all" | "used" | "waiting">("all");
  const load = useCallback(() => fetchDesk(side, businessId).then(setDesk).catch((e) => setError(e?.message || "The coupons could not be loaded.")), [side, businessId]);
  useEffect(() => { void load(); }, [load]);
  if (!desk) return error ? <p role="alert">{error}</p> : null;
  if (!desk.ready || !desk.coupons.length) return null;
  const open = desk.coupons.filter((c) => c.state === "open"), chosen = open.find((c) => c.code === code) || open[0];
  const ask = async (job: () => Promise<{ ticket: TicketView }>) => { setBusy(true); setError(""); setFound(null); try { setFound({ t: (await job()).ticket }); return true; } catch (e: any) { setError(e?.message || "This did not work. Please try again."); return false; } finally { setBusy(false); } };
  const check = () => { const serial = readSerial(typed); if (!serial) { setFound(null); return setError("Write the full number, such as AEA-F5HFKR-0007-K7M2."); } void ask(() => deskLook(side, businessId, serial)); };
  const give = async () => { if (!who.trim()) return setError("Write the number of the customer."); if (await ask(() => deskGive(side, businessId, chosen.code, who.trim()))) { setWho(""); void load(); } };
  const rows = desk.tickets.filter((t) => only === "all" || (only === "used") === Boolean(t.usedAt)), offer = (id: string) => desk.coupons.find((c) => c.id === id);
  return <section className="aea-self coupon-desk" aria-label="Coupon counter"><div className="aea-self__card">
    <h4>Coupon counter</h4>
    <p>Every customer has an own number that works once. Scan the code on the customer's coupon with your phone, or write the number here.</p>
    <form className="coupon-line" onSubmit={(e) => { e.preventDefault(); check(); }}><label>Coupon number<input value={typed} maxLength={120} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="AEA-F5HFKR-0007-K7M2" onChange={(e) => { setTyped(e.target.value); setError(""); }} /></label><button className="aea-self__button" disabled={busy}>Check</button></form>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {found && <CouponResult key={found.t.serial} t={found.t} justClosed={found.closed} onClose={async () => { const { ticket } = await deskClose(side, businessId, found.t.serial); setFound({ t: ticket, closed: true }); setTyped(""); void load(); }} />}
    {chosen && <details><summary>The customer has no number</summary><form className="coupon-line" onSubmit={(e) => { e.preventDefault(); void give(); }}>
      {open.length > 1 && <label>Coupon<select value={chosen.code} onChange={(e) => setCode(e.target.value)}>{open.map((c) => <option key={c.id} value={c.code}>{c.discount}, {c.title}</option>)}</select></label>}
      <label>{chosen.membersOnly ? "Member number" : "Member number or mobile number"}<input value={who} maxLength={100} autoComplete="off" onChange={(e) => { setWho(e.target.value); setError(""); }} /></label><button className="aea-self__button aea-self__button--plain" disabled={busy}>Give a number</button></form>
      <p className="aea-self__muted">The same person always gets the same number, so nobody gets the discount twice.</p></details>}
    <ul className="coupon-counts">{desk.coupons.map((c) => <li key={c.id}><strong dir="auto">{c.discount}, {c.title}</strong> <span>{c.given} given, {c.used} used{c.state === "open" ? "" : c.state === "ended" ? ", ended" : c.state === "not_started" ? ", starts later" : ", closed"}</span></li>)}</ul>
    {desk.tickets.length > 0 && <details open={side === "office"}><summary>All numbers ({desk.tickets.length}{desk.tickets.length === 300 ? ", newest" : ""})</summary>
      <label className="coupon-filter">Show<select value={only} onChange={(e) => setOnly(e.target.value as typeof only)}><option value="all">All numbers</option><option value="used">Used</option><option value="waiting">Not used yet</option></select></label>
      <ul className="coupon-list">{rows.map((t) => <li key={t.serial}><span className="coupon-serial">{t.serial}</span><span dir="auto">{t.holderName}{t.memberNo ? `, ${t.memberNo}` : ""}</span><span>{desk.coupons.length > 1 && offer(t.couponId) ? `${offer(t.couponId)!.discount}, ${offer(t.couponId)!.title}. ` : ""}{t.usedAt ? `Used on ${usedText(t.usedAt)}` : `Given on ${offerDay(t.givenOn.slice(0, 10))}, not used yet`}</span></li>)}{!rows.length && <li>No number here.</li>}</ul></details>}
  </div></section>;
}
