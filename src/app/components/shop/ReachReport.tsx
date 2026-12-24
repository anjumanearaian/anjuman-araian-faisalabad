// GOV-09/14: what the website brought a company, in numbers it can check. Only daily totals exist; no person is recorded.
import { MessageCircle } from "lucide-react";
import type { ShopAccount } from "../../../../backend/lib/shopTypes";
import { whatsappLinkFor } from "../../lib/whatsapp";

export function reachMessage(a: ShopAccount) {
  const m = a.reach.month, y = a.reach.year, goods = a.items.reduce((n, i) => n + i.contacts, 0), work = a.counts.filter((c) => c.done).map((c) => `${c.done} × ${c.name}`);
  return [`Assalam-o-Alaikum. Report of ${a.name} on anjumanearaian.org`, "", "Last 30 days:", `Your page was opened ${m.page} times`, `Call or WhatsApp was pressed ${m.call + m.whatsapp} times`, "", "This package year:", `Page opened ${y.page} times, Call or WhatsApp pressed ${y.call + y.whatsapp} times`, ...(goods ? [`Products contacted ${goods} times`] : []), ...(a.couponOpens ? [`Coupons opened ${a.couponOpens} times`] : []), ...(work.length ? [`Promotion done: ${work.join(", ")}`] : []), "", `Your page: https://anjumanearaian.org/business/${a.slug}`, "Anjuman-e-Araian Faisalabad"].join("\n");
}
export function ReachReport({ a, send }: { a: ShopAccount; send?: boolean }) {
  const m = a.reach.month, y = a.reach.year, chat = send ? whatsappLinkFor(a.whatsapp, reachMessage(a)) : null;
  const rows: Array<[string, number, number]> = [["Page opened", m.page, y.page], ["Call pressed", m.call, y.call], ["WhatsApp pressed", m.whatsapp, y.whatsapp], ["Website opened", m.website, y.website]];
  return <section className="aea-self__card"><h4>What the website brought</h4>
    <table className="biz-rates shop-reach"><thead><tr><th scope="col">Result</th><th scope="col">Last 30 days</th><th scope="col">Package year</th></tr></thead><tbody>{rows.map(([label, month, year]) => <tr key={label}><th scope="row">{label}</th><td>{month.toLocaleString("en-US")}</td><td>{year.toLocaleString("en-US")}</td></tr>)}</tbody></table>
    <p className="aea-self__muted">{a.couponOpens > 0 && `Coupons were opened ${a.couponOpens} times. `}These are openings and presses, not different people. Ask new customers where they heard of you, so you also know the sales.</p>
    {send && (chat ? <div className="aea-self__actions"><a className="aea-self__button aea-self__button--whatsapp" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden style={{ marginRight: 8 }} />Send this report on WhatsApp</a></div> : <p>Add the WhatsApp number of this business to send it the report.</p>)}</section>;
}
