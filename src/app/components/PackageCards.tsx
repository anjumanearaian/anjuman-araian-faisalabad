// GOV-03/04: listing packages with the member and the non-member price side by side, from the one approved record.
import { Check } from "lucide-react";
import { Link } from "react-router";
import { benefitLines, type BusinessFee } from "../../../backend/lib/membershipFees";
import { useSponsorshipPackages } from "../lib/businessStore";

const GREEN = "#1a4d2e", GOLD = "#c8a04a";
const rs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
export const openPackages = (view: Record<string, BusinessFee>) => Object.values(view).filter((p) => p.active);

/** `choose` makes the cards a choice on the form; `member` marks the price this person pays. */
export function PackageCards({ member, value, choose }: { member?: boolean; value?: string; choose?: (key: string) => void }) {
  const list = openPackages(useSponsorshipPackages());
  return <div role={choose ? "radiogroup" : undefined} aria-label={choose ? "Listing package" : undefined} style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))" }}>{list.map((p) => {
    const picked = value === p.key, saving = p.amount - p.memberAmount;
    const price = (label: string, amount: number, mine: boolean | undefined) => <div style={{ flex: "1 1 0", minWidth: 0, borderRadius: 8, padding: "10px 12px", background: mine ? "#eaf4ee" : "#f6f4ef", border: `1px solid ${mine ? GREEN : "transparent"}` }}><span style={{ display: "block", fontSize: 13, color: "#48564d" }}>{label}</span><strong style={{ display: "block", fontSize: 19, color: GREEN }}>{rs(amount)}</strong>{mine && <span style={{ fontSize: 13, color: GREEN, fontWeight: 700 }}>Your price</span>}</div>;
    const body = <>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}><strong style={{ color: GREEN, fontSize: 18, fontFamily: "'Playfair Display', serif" }}>{p.name}</strong>{picked && <Check size={20} color={GREEN} aria-label="Chosen" />}</span>
      <span style={{ display: "flex", gap: 8 }}>{price("Member, 1 year", p.memberAmount, member === true)}{price("Non-member, 1 year", p.amount, member === false)}</span>
      {saving > 0 && <span style={{ color: "#6d4f0d", fontWeight: 700, fontSize: 14 }}>Members save {rs(saving)} every year</span>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>{benefitLines(p.benefits).map((x) => <li key={x} style={{ display: "flex", gap: 8, fontSize: 15, color: "#3b473f", lineHeight: 1.5 }}><Check size={16} color={GOLD} style={{ marginTop: 3, flex: "none" }} aria-hidden /><span dir="auto">{x}</span></li>)}</ul>
    </>;
    const style: React.CSSProperties = { display: "grid", gap: 12, alignContent: "start", textAlign: "left", background: picked ? "#fffaf0" : "white", border: `2px solid ${picked ? GOLD : "#e1e6e2"}`, borderRadius: 12, padding: 16, font: "inherit", minWidth: 0 };
    return choose ? <button key={p.key} type="button" role="radio" aria-checked={picked} onClick={() => choose(p.key)} style={{ ...style, cursor: "pointer" }}>{body}</button> : <article key={p.key} style={style}>{body}</article>;
  })}</div>;
}

/** Shown to people who are not signed in as an approved member and would pay more. */
export function MemberPriceNote() {
  const list = openPackages(useSponsorshipPackages()), saving = Math.max(0, ...list.map((p) => p.amount - p.memberAmount));
  if (!saving) return null;
  return <p style={{ background: "#fbf3df", border: "1px solid #ead6a2", borderRadius: 10, padding: "12px 14px", margin: "14px 0 0", color: "#4d3a0c", fontSize: 15, lineHeight: 1.6 }}>Approved members save up to {rs(saving)} a year. <Link to="/member/login" style={{ color: GREEN, fontWeight: 700 }}>Log in</Link> to get the member price, or <Link to="/member/register" style={{ color: GREEN, fontWeight: 700 }}>become a member</Link> first.</p>;
}
