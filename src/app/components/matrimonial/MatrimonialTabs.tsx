// GOV-02: the same four places on every matrimonial page. Bottom bar on phones, a row on wide screens.
import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { ClipboardList, HeartHandshake, Search, UserRound } from "lucide-react";

const TABS = [
  { to: "/matrimonial/profiles", label: "Profiles", ur: "رشتے", Icon: Search },
  { to: "/matrimonial/matches", label: "Matches", ur: "میچ", Icon: HeartHandshake },
  { to: "/matrimonial/requests", label: "Requests", ur: "درخواستیں", Icon: ClipboardList },
  { to: "/matrimonial", label: "My file", ur: "میری فائل", Icon: UserRound },
];
export function useBottomBar() {
  useEffect(() => { document.body.classList.add("has-bottom-bar"); return () => document.body.classList.remove("has-bottom-bar"); }, []);
}
export function MatrimonialTabs() {
  const { pathname } = useLocation();
  useBottomBar();
  return <nav aria-label="Matrimonial sections" className="mat-tabs">
    {TABS.map(({ to, label, ur, Icon }) => <Link key={to} to={to} aria-current={pathname === to || (to === "/matrimonial/profiles" && pathname.startsWith("/rishta/")) ? "page" : undefined}><Icon size={22} aria-hidden="true"/><span>{label}</span><span lang="ur" className="mat-tabs-ur">{ur}</span></Link>)}
    <style>{`
      .mat-tabs{display:flex;gap:8px;max-width:1120px;margin:18px auto 0;padding:0 16px;box-sizing:border-box}
      .mat-tabs a{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;border-radius:10px;border:1px solid #b9cfc1;background:white;color:#1a4d2e;text-decoration:none;font-size:16px;font-weight:700}
      .mat-tabs a[aria-current]{background:#1a4d2e;color:white;border-color:#1a4d2e}
      .mat-tabs a:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}
      .mat-tabs-ur{font-size:16px;font-weight:500}
      @media(max-width:760px){
        .mat-tabs{position:fixed;left:0;right:0;bottom:0;z-index:900;margin:0;gap:0;padding:0 0 env(safe-area-inset-bottom);background:#123f29;max-width:none}
        .mat-tabs a{flex-direction:column;gap:2px;min-height:62px;border:0;border-radius:0;background:transparent;color:#d5e5db;font-size:14px;border-top:3px solid transparent}
        .mat-tabs a[aria-current]{background:#1c5537;color:white;border-top-color:#c8a04a}
        .mat-tabs-ur{display:none}
      }`}</style>
  </nav>;
}
