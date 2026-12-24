// GOV-02/04: the same fee record in Settings (to propose) and Finance (to approve). Nothing is entered twice.
import { useEffect } from "react";
import { FINANCE_CSS, Notice } from "../finance/shared";
import { MatrimonialFeePolicy } from "../MatrimonialFeePolicy";
import { MembershipFees } from "./MembershipFees";
import { FeeHistory, useFees } from "./shared";

export function FeesPanel({ canEdit, place }: { canEdit: boolean; place: "settings" | "finance" }) {
  const { view, error, message, busy, load, act } = useFees();
  // Links such as /admin/settings#matrimonial-rate-list open at the right part once the fees have loaded.
  const loaded = Boolean(view);
  useEffect(() => { if (loaded && place === "settings" && ["#matrimonial-rate-list", "#membership-fees"].includes(window.location.hash)) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" }); }, [loaded, place]);
  const waiting = view ? [view.membership.pending, view.matrimonial.pending].filter(Boolean).length : 0;
  return <div className="fin fin-stack">
    {place === "settings" && <style>{FINANCE_CSS}</style>}
    <p>{place === "settings" ? view?.me.canApplyNow ? <>Change a fee, write the reason and save. The website, forms and receipts use it at once.</> : <>Change a fee here and submit it. A different officer approves it in <a href="/admin/finance#finance-fees">Finance, Fees &amp; approvals</a>. The new fee then shows on the website, forms and receipts by itself.</> : <>{waiting ? `${waiting} fee ${waiting === 1 ? "change is" : "changes are"} waiting for approval.` : "No fee change is waiting for approval."} {canEdit ? <>You can add a category or change a fee here or in <a href="/admin/settings#membership-fees">Site Settings</a>. Both are the same record.</> : <>The Admin adds categories and changes fees in <a href="/admin/settings#membership-fees">Site Settings</a>.</>}</>}</p>
    <div id="fee-answer" aria-live="polite">{message && <Notice kind="info">{message}</Notice>}</div>
    {error && <Notice kind="error">{error} <button type="button" className="fin-btn" onClick={() => void load()}>Refresh</button></Notice>}
    {!view ? !error && <p className="fin-empty" role="status">Loading fees…</p> : <>
      <div id="membership-fees" style={{ scrollMarginTop: 90 }}><MembershipFees view={view} busy={busy} act={act} canEdit={canEdit} /></div>
      <div id="matrimonial-rate-list" style={{ scrollMarginTop: 90 }}><MatrimonialFeePolicy view={view} busy={busy} act={act} canEdit={canEdit} /></div>
      <FeeHistory rows={view.history} />
    </>}
  </div>;
}
