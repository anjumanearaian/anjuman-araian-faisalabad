// GOV-02/04: the same fee record in Settings (to propose) and Finance (to approve). Nothing is entered twice.
import { useEffect, useRef, useState } from "react";
import { FINANCE_CSS, Notice } from "../finance/shared";
import { MatrimonialFeePolicy } from "../MatrimonialFeePolicy";
import { MembershipFees } from "./MembershipFees";
import { FeeHistory, useFees } from "./shared";

type Tab = "membership" | "business" | "promotion" | "bazaar" | "matrimonial" | "history";
const TABS: Array<[Tab, string, string]> = [["membership", "Membership", "#membership-fees"], ["business", "Business packages", "#business-packages"], ["promotion", "Promotion prices", "#promotion-prices"], ["bazaar", "Araian Bazaar", "#bazaar-fees"], ["matrimonial", "Matrimonial", "#matrimonial-rate-list"], ["history", "Fee history", "#fee-history"]];

export function FeesPanel({ canEdit, place }: { canEdit: boolean; place: "settings" | "finance" }) {
  const { view, error, message, busy, load, act } = useFees();
  // Links such as /admin/settings#matrimonial-rate-list open the right tab.
  const [tab, setTab] = useState<Tab>(() => TABS.find(([, , hash]) => hash === window.location.hash)?.[0] || "membership"), chosen = useRef(TABS.some(([, , hash]) => hash === window.location.hash));
  const loaded = Boolean(view), onlyMatrimonial = Boolean(view && view.matrimonial.pending && !view.membership.pending);
  // In Finance the tab with a waiting proposal opens first.
  useEffect(() => { if (loaded && !chosen.current && place === "finance" && onlyMatrimonial) setTab("matrimonial"); chosen.current ||= loaded; }, [loaded, place, onlyMatrimonial]);
  const mark = (key: Tab) => (key === "matrimonial" ? view?.matrimonial.pending : key === "membership" ? view?.membership.pending : null) ? " (1 waiting)" : "";
  const waiting = view ? [view.membership.pending, view.matrimonial.pending].filter(Boolean).length : 0;
  return <div className="fin fin-stack">
    {place === "settings" && <style>{FINANCE_CSS}</style>}
    <p>{place === "settings" ? view?.me.canApplyNow ? <>Change a fee, write the reason and save. The website, forms and receipts use it at once.</> : <>Change a fee here and submit it. A different officer approves it in <a href="/admin/finance#finance-fees">Finance, Fees &amp; approvals</a>. The new fee then shows on the website, forms and receipts by itself.</> : <>{waiting ? `${waiting} fee ${waiting === 1 ? "change is" : "changes are"} waiting for approval.` : "No fee change is waiting for approval."} {canEdit ? <>You can add a category or change a fee here or in <a href="/admin/settings#membership-fees">Site Settings</a>. Both are the same record.</> : <>The Admin adds categories and changes fees in <a href="/admin/settings#membership-fees">Site Settings</a>.</>}</>}</p>
    <div id="fee-answer" aria-live="polite">{message && <Notice kind="info">{message}</Notice>}</div>
    {error && <Notice kind="error">{error} <button type="button" className="fin-btn" onClick={() => void load()}>Refresh</button></Notice>}
    {!view ? !error && <p className="fin-empty" role="status">Loading fees…</p> : <>
      <nav className="fin-tabs" aria-label="Kinds of fees">{TABS.map(([key, label]) => <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>{label}{mark(key)}</button>)}</nav>
      <div id="membership-fees" hidden={["matrimonial", "history"].includes(tab)}><MembershipFees view={view} busy={busy} act={act} canEdit={canEdit} part={tab === "business" || tab === "promotion" || tab === "bazaar" ? tab : "membership"} /></div>
      <div id="matrimonial-rate-list" hidden={tab !== "matrimonial"}><MatrimonialFeePolicy view={view} busy={busy} act={act} canEdit={canEdit} /></div>
      {tab === "history" && <FeeHistory rows={view.history} />}
    </>}
  </div>;
}
