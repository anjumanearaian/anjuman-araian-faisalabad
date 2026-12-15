import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, CalendarClock, CheckCircle2, ChevronDown, ClipboardList, Database, FileText, History, Info, Mail, RefreshCw, Send, Settings, ShieldCheck, Users } from "lucide-react";
import { apiClient } from "../../lib/apiClient";

type Outcome = { outcome: string; count: number };
type Status = {
  gates?: Record<string,boolean>;
  interest?: number|null;
  registrationStats?: {attemptedAccounts:number;optedOut:number;limitReached:number;lastAttemptAt:string|null}|null;
  profileStats?: {attemptedProfiles:number;optedOut:number;lastAttemptAt:string|null}|null;
  observedAt?: string;
  stages?: {stage:string;payment:string;count:number}[];
  previews?: string[];
  reminderSubject?:string;
  history?: {attempted:string;outcome:string;count:number}[] | null;
  registration: Outcome[] | null;
  profile: Outcome[] | null;
  completion: { status: string; count: number }[];
  profileRemindersEnabled: boolean;
  evidence: string;
};

const count = (n: number | null | undefined) => n == null ? "Unavailable" : n.toLocaleString("en-PK");
const datePKT=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})+" PKT":"No recorded attempt";
const outcomeLabel = (value: string) => value === "sent" ? "SMTP accepted" : value === "mailbox_full" ? "Mailbox full — check provider retries" : value.replace(/_/g," ");
const configRows = [
  ["SMTP configured","Email delivery"],
  ["Cron secret configured","Scheduled tasks (Cron)"],
  ["Registration ledger upgraded","Registration reminder history"],
  ["Profile ledger","Profile reminder history"],
  ["Interest view","Interest registration view"],
] as const;
const previewNames = ["Interest reminder","Incomplete form reminder (34% example)","Ready to submit"];

// GOV-09/12: protected aggregate endpoint only. No applicant identities, secret
// values, mutation endpoints, test-email sends or scheduler activation in this UI.
export function MembershipNotificationStatus() {
  const [data, setData] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<string|null>(null);
  const [advanced,setAdvanced] = useState(false);
  const [historyFilter,setHistoryFilter]=useState("all");
  const [letterIndex,setLetterIndex]=useState(0);
  const [copyStatus,setCopyStatus]=useState("");
  const stagesRef=useRef<HTMLElement>(null),historyRef=useRef<HTMLElement>(null),previewsRef=useRef<HTMLElement>(null);
  const inFlight=useRef(false);
  async function refresh() {
    if(inFlight.current)return;
    inFlight.current=true;setLoading(true);setError("");
    try { setData(await apiClient<Status>("/members/notification-status", { cache: "no-store" }));setUpdated(new Date().toISOString()); }
    catch { setData(null);setUpdated(null);setError("Notification evidence could not be loaded. Use Refresh status to try again."); }
    finally { inFlight.current=false;setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  const letter=data?.previews?.[letterIndex];
  async function copyLetter(){
    if(!letter)return;
    try { await navigator.clipboard.writeText([data?.reminderSubject,letter].filter(Boolean).join("\n\n"));setCopyStatus("Reminder letter copied."); }
    catch { setCopyStatus("Clipboard unavailable. Select and copy the preview text manually."); }
  }
  const gates=data?.gates;
  const interestBuild=import.meta.env.VITE_MEMBERSHIP_INTEREST_ENABLED==="true";
  const controls=[{label:"Interest reminders",on:gates?.["Interest reminders enabled"],ready:gates?.["Interest view"]===true&&interestBuild&&gates?.["Registration ledger upgraded"]===true},{label:"Draft reminders",on:gates?.["Draft reminders enabled"],ready:gates?.["Registration ledger upgraded"]===true},{label:"Profile reminders",on:data?.profileRemindersEnabled,ready:gates?.["Profile ledger"]===true}];
  const enabled=data?controls.filter(x=>x.on===true).length:undefined;
  const disabled=data?controls.filter(x=>x.on===false).length:undefined;
  const schedulerReady=gates?.["SMTP configured"]===true&&gates?.["Cron secret configured"]===true;
  const configured=Boolean(data&&schedulerReady&&controls.some(x=>x.on===true&&x.ready));
  const stageCount=data?.stages?.reduce((sum,row)=>sum+row.count,0);
  const filteredHistory=data?.history?.filter(row=>historyFilter==="all"||row.outcome===historyFilter);
  const historyOptions=Array.from(new Set((data?.history||[]).map(row=>row.outcome)));
  const completed=(status:string)=>data?data.completion.filter(x=>x.status.toLowerCase()===status).reduce((sum,row)=>sum+row.count,0):undefined;
  const stageTotal=(stage:string,payment?:string)=>data?.stages?data.stages.filter(x=>x.stage.toLowerCase()===stage&&(!payment||x.payment.toLowerCase()===payment)).reduce((sum,row)=>sum+row.count,0):undefined;
  const moveTo=(target:HTMLElement|null)=>{target?.focus({preventScroll:true});target?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
  return <section className="mn-dashboard" aria-label="Membership notifications" aria-busy={loading}>
    <style>{`
      .mn-dashboard{--mn-green:#194b35;--mn-muted:#52645a;--mn-border:#d8e3da;--mn-cream:#f8f7f1;color:#21382a;background:#fff;border:1px solid #e2d9bd;border-radius:16px;padding:clamp(12px,2vw,24px);font-size:15px;line-height:1.5;margin-bottom:16px;box-sizing:border-box}
      .mn-dashboard *{box-sizing:border-box;min-width:0}.mn-dashboard h2,.mn-dashboard h3,.mn-dashboard p{margin:0}.mn-dashboard h2{font-size:clamp(20px,2.4vw,28px);line-height:1.25;color:var(--mn-green)}.mn-dashboard h3{font-size:18px;color:var(--mn-green)}.mn-dashboard p{color:var(--mn-muted)}.mn-dashboard .mn-head{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:20px}.mn-dashboard .mn-title{display:flex;align-items:center;gap:14px;flex:1 1 440px}.mn-dashboard .mn-hero-icon{display:grid;place-items:center;background:#edf4e8;color:var(--mn-green);width:58px;height:58px;flex:0 0 58px;border-radius:14px}.mn-dashboard .mn-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.mn-dashboard .mn-tag{display:inline-flex;gap:7px;align-items:center;border:1px solid var(--mn-border);border-radius:9px;background:#f1f5ee;padding:8px 11px;font-size:13px;font-weight:700}.mn-dashboard .mn-tag.warn{background:#fff7e6;color:#805510;border-color:#e5d3a6}.mn-dashboard .mn-metrics{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:18px}.mn-dashboard .mn-metric{background:#f5f8f3;border:1px solid var(--mn-border);border-radius:11px;padding:13px;display:flex;gap:9px;align-items:flex-start}.mn-dashboard .mn-metric.attention{background:#fff7eb;border-color:#ead6b7}.mn-dashboard .mn-metric svg{color:var(--mn-green);flex-shrink:0;margin-top:3px}.mn-dashboard .mn-metric small{display:block;color:#53665a;font-weight:600;font-size:12px}.mn-dashboard .mn-number{display:block;color:var(--mn-green);font-size:clamp(19px,2vw,27px);font-weight:800;line-height:1.35;overflow-wrap:anywhere}.mn-dashboard .mn-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:15px;margin-bottom:15px;align-items:start}.mn-dashboard .mn-panel{border:1px solid var(--mn-border);border-radius:12px;padding:14px;background:#fff;scroll-margin-top:15px}.mn-dashboard .mn-panel:focus{outline:2px solid #bd9b4d;outline-offset:3px}.mn-dashboard .mn-panel-head{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;background:#eff4ea;border-radius:8px;margin-bottom:12px;color:var(--mn-green)}.mn-dashboard .mn-panel-head svg{flex:0 0 auto;margin-top:3px}.mn-dashboard .mn-panel-head p{font-size:13px;margin-top:3px}.mn-dashboard .mn-row{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #e6ece6;padding:10px 2px;flex-wrap:wrap}.mn-dashboard .mn-row:last-child{border:0}.mn-dashboard .mn-state{font-size:12px;font-weight:700;border-radius:20px;padding:4px 10px;color:#47574e;background:#edf0ed}.mn-dashboard .mn-state.on{color:#18572e;background:#e3f3de}.mn-dashboard .mn-state.off{color:#82510d;background:#fff1d9}.mn-dashboard .mn-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}.mn-dashboard button{font:inherit;font-size:14px;font-weight:700;min-height:44px;border:1px solid var(--mn-green);border-radius:8px;padding:9px 12px;display:flex;align-items:center;justify-content:center;gap:8px;background:white;color:var(--mn-green);cursor:pointer;text-align:left}.mn-dashboard button svg{flex-shrink:0}.mn-dashboard button.mn-primary{background:var(--mn-green);color:#fff}.mn-dashboard button:disabled{cursor:not-allowed;border-color:#d5ddd6;background:#f3f4f3;color:#67746a}.mn-dashboard button:not(:disabled):hover{filter:brightness(.95)}.mn-dashboard button:focus-visible,.mn-dashboard summary:focus-visible{outline:3px solid #c8a04a;outline-offset:3px}.mn-dashboard .mn-note{background:#f8f7ef;border:1px solid #e7e0ca;border-radius:8px;padding:12px;margin-top:12px;font-size:13px}.mn-dashboard .mn-preview{border:1px solid var(--mn-border);border-radius:8px;background:#fafbf8;margin:8px 0;padding:11px}.mn-dashboard .mn-preview summary{cursor:pointer;font-weight:700;color:var(--mn-green);list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px}.mn-dashboard .mn-preview summary::-webkit-details-marker{display:none}.mn-dashboard .mn-preview[open] summary svg{transform:rotate(180deg)}.mn-dashboard .mn-copy{margin-top:10px;padding-top:10px;border-top:1px solid var(--mn-border);overflow-wrap:anywhere}.mn-dashboard .mn-copy p{margin:0 0 8px;font-size:14px;white-space:pre-wrap}.mn-dashboard .mn-table-wrap{overflow-x:auto}.mn-dashboard table{border-collapse:collapse;width:100%;font-size:14px}.mn-dashboard th{background:#edf4e8;color:var(--mn-green);text-align:left;padding:9px}.mn-dashboard td{padding:9px;border-bottom:1px solid #e6ece6;overflow-wrap:anywhere}.mn-dashboard .mn-count{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.mn-dashboard .mn-footer{display:flex;gap:10px;align-items:flex-start;background:#eff4ea;color:var(--mn-green);padding:12px;border-radius:9px;font-size:13px}.mn-dashboard .mn-footer svg{flex-shrink:0}.mn-dashboard .mn-error{background:#fff1ef;border:1px solid #ecc9c3;color:#8b2720;padding:12px;border-radius:8px;margin-bottom:12px}.mn-dashboard .mn-advanced{margin-top:13px}.mn-dashboard .mn-advanced ul{padding-left:22px;margin:8px 0}.mn-dashboard .mn-empty{padding:10px 0;font-size:14px}.mn-dashboard .mn-subtitle{font-size:13px;color:var(--mn-muted);margin:10px 0 5px}
      .mn-dashboard .mn-data-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px}.mn-dashboard .mn-data-cell{background:#f8faf6;border:1px solid var(--mn-border);border-radius:9px;padding:12px}.mn-dashboard .mn-data-cell small{display:block;font-size:13px;color:var(--mn-muted)}.mn-dashboard .mn-data-cell strong{display:block;font-size:20px;color:var(--mn-green);overflow-wrap:anywhere}.mn-dashboard .mn-breakdown{margin:12px 0}.mn-dashboard .mn-breakdown .mn-row{border:0;padding:7px 0}.mn-dashboard .mn-track{height:9px;border-radius:8px;background:#e8eee6;overflow:hidden}.mn-dashboard .mn-track>div{height:100%;background:var(--mn-green);border-radius:8px}.mn-dashboard .mn-filter{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;font-weight:600}.mn-dashboard .mn-filter select{font:inherit;font-size:14px;border:1px solid var(--mn-border);border-radius:8px;padding:10px;min-height:44px;background:#fff;color:var(--mn-green)}@media(max-width:760px){.mn-dashboard .mn-data-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      .mn-dashboard .mn-letter{border:1px solid var(--mn-border);border-radius:10px;overflow:hidden;background:#fff}.mn-dashboard .mn-letter header{background:var(--mn-green);color:#fff;padding:15px;display:flex;gap:10px;align-items:center}.mn-dashboard .mn-letter header svg{flex-shrink:0}.mn-dashboard .mn-letter header small{display:block;color:#e0eee4;font-size:12px}.mn-dashboard .mn-letter-body{padding:clamp(12px,2vw,20px)}.mn-dashboard .mn-letter-subject{border-bottom:1px solid var(--mn-border);padding-bottom:12px;margin-bottom:14px}.mn-dashboard .mn-letter-subject small,.mn-dashboard .mn-letter-subject strong{display:block}.mn-dashboard .mn-letter-subject small{font-size:12px;color:var(--mn-muted);margin-bottom:5px}.mn-dashboard .mn-letter-body p{font-size:15px;line-height:1.85;margin:0 0 12px;white-space:pre-wrap;overflow-wrap:anywhere}.mn-dashboard .mn-letter-link{background:#f1f6ee;border:1px solid var(--mn-border);padding:13px;border-radius:8px;text-align:center;margin:15px 0}.mn-dashboard .mn-letter-link a{display:block;background:var(--mn-green);color:#fff;border-radius:7px;padding:12px;text-decoration:none;font-weight:700;line-height:1.5}.mn-dashboard .mn-letter-link a:focus-visible{outline:3px solid #c8a04a;outline-offset:3px}.mn-dashboard .mn-letter-link small{display:block;font-size:12px;overflow-wrap:anywhere;margin-top:8px;color:var(--mn-muted)}.mn-dashboard .mn-letter footer{border-top:1px solid var(--mn-border);padding-top:12px;font-size:13px;color:var(--mn-muted)}
      @media(max-width:1100px){.mn-dashboard .mn-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:760px){.mn-dashboard .mn-grid{grid-template-columns:1fr}.mn-dashboard .mn-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.mn-dashboard .mn-title{align-items:flex-start}.mn-dashboard .mn-hero-icon{width:44px;height:44px;flex-basis:44px}}@media(max-width:380px){.mn-dashboard .mn-actions{grid-template-columns:1fr}.mn-dashboard .mn-metrics{grid-template-columns:1fr 1fr}.mn-dashboard .mn-metric{padding:9px;gap:5px}.mn-dashboard .mn-metric svg{width:16px}.mn-dashboard .mn-number{font-size:17px}}
    `}</style>
    <header className="mn-head">
      <div className="mn-title"><span className="mn-hero-icon"><Mail size={30} aria-hidden="true"/></span><div><h2>Membership Follow-up &amp; Reminders</h2><p>Registration forms, email previews and automated follow-up status.</p></div></div>
      <div className="mn-status"><span className={"mn-tag "+(configured?"":"warn")}><Bell size={16} aria-hidden="true"/>{!data?"Status unavailable":configured?"Automation configured":"Automation not ready / disabled"}</span><span className="mn-tag"><CalendarClock size={16} aria-hidden="true"/>09:00 PKT</span></div>
    </header>
    {error&&<div className="mn-error" role="alert">{error}</div>}
    <p role="status" className="mn-subtitle">{loading?"Loading latest status…":updated?"Last refreshed: "+datePKT(data?.observedAt||updated):"No current evidence loaded."}</p>
    <div className="mn-metrics">
      {[
        {label:"Incomplete forms",value:completed("incomplete"),Icon:FileText,attention:true},
        {label:"Submitted forms",value:completed("submitted"),Icon:Send},
        {label:"Submitted · payment verified",value:stageTotal("submitted","verified"),Icon:ShieldCheck},
        {label:"Reminder types enabled",value:enabled,Icon:Bell},
        {label:"Reminder types disabled",value:disabled,Icon:BellOff,attention:true},
        {label:"Ready to submit",value:stageTotal("ready to submit"),Icon:CheckCircle2}
      ].map(({label,value,Icon,attention})=><div className={"mn-metric"+(attention?" attention":"")} key={label}><Icon size={20} aria-hidden="true"/><div><small>{label}</small><strong className="mn-number">{count(value)}</strong></div></div>)}
    </div>
    <section className="mn-panel" style={{marginBottom:15}} aria-label="Database follow-up summary">
      <div className="mn-panel-head"><Database size={24} aria-hidden="true"/><div><h3>Follow-up database summary</h3><p>Live aggregate records, separate from form totals and mail delivery.</p></div></div>
      <div className="mn-data-grid">
        {[
          ["Pending interest accounts",data?.interest],
          ["Accounts with a reminder attempt",data?.registrationStats?.attemptedAccounts],
          ["Registration opt-outs",data?.registrationStats?.optedOut],
          ["Accounts at two-attempt limit",data?.registrationStats?.limitReached],
          ["Profiles with a reminder attempt",data?.profileStats?.attemptedProfiles],
          ["Profile opt-outs",data?.profileStats?.optedOut]
        ].map(([label,value])=><div className="mn-data-cell" key={String(label)}><small>{label}</small><strong>{count(value as number|null|undefined)}</strong></div>)}
      </div>
      <div className="mn-row"><span>Last registration reminder attempt</span><strong>{data?.registrationStats?datePKT(data.registrationStats.lastAttemptAt):"Ledger unavailable"}</strong></div>
      <div className="mn-row"><span>Last profile reminder attempt</span><strong>{data?.profileStats?datePKT(data.profileStats.lastAttemptAt):"Ledger unavailable"}</strong></div>
      <p className="mn-note">Pending interest is a count from the existing interest view, not an eligible sending queue. Registration and profile totals may overlap; do not add them to calculate unique recipients. Missing data is not counted as zero.</p>
    </section>
    <div className="mn-grid">
      <section className="mn-panel">
        <div className="mn-panel-head"><Settings size={24} aria-hidden="true"/><div><h3>System configuration</h3><p>Services required for automated reminders.</p></div></div>
        {configRows.map(([key,label])=><div className="mn-row" key={key}><span>{label}</span><span className={"mn-state "+(gates?.[key]===true?"on":gates?.[key]===false?"off":"")}>{gates?.[key]===true?"Ready":gates?.[key]===false?"Not ready":"Unknown"}</span></div>)}
        <div className="mn-row"><span>Interest form (website)</span><span className={"mn-state "+(interestBuild?"on":"off")}>{interestBuild?"Enabled":"Disabled"}</span></div>
        <button type="button" aria-expanded={advanced} onClick={()=>setAdvanced(x=>!x)} style={{marginTop:12}}><Settings size={17} aria-hidden="true"/>{advanced?"Hide technical details":"Advanced settings & requirements"}</button>
        {advanced&&<div className="mn-advanced mn-note"><strong>Technical setup</strong><ul><li>Install missing reminder ledgers and interest view using the approved database release process.</li><li>Verify email transport and scheduler configuration.</li><li>Enable the intended reminder types only after authorized setup and testing.</li></ul>Configuration alone does not prove that a scheduled job ran. No secret values are displayed here.</div>}
      </section>
      <section className="mn-panel">
        <div className="mn-panel-head"><Bell size={24} aria-hidden="true"/><div><h3>Reminder controls</h3><p>Review status, email copy and recent results.</p></div></div>
        {controls.map(c=><div className="mn-row" key={c.label}><strong>{c.label}</strong><span className={"mn-state "+(c.on===true?"on":c.on===false?"off":"")}>{c.on===true?"Configured ON":c.on===false?"OFF":"Unknown"}{c.on===true&&(!c.ready||!schedulerReady)?" · setup incomplete":""}</span></div>)}
        <div className="mn-actions">
          <button type="button" disabled aria-describedby="mn-control-limit"><Users size={18} aria-hidden="true"/>Enable interest reminders</button>
          <button type="button" disabled aria-describedby="mn-control-limit"><FileText size={18} aria-hidden="true"/>Enable draft reminders</button>
          <button type="button" disabled aria-describedby="mn-control-limit"><Bell size={18} aria-hidden="true"/>Enable profile reminders</button>
          <button type="button" disabled aria-describedby="mn-control-limit"><Send size={18} aria-hidden="true"/>Send test email</button>
          <button type="button" onClick={()=>moveTo(stagesRef.current)}><ClipboardList size={18} aria-hidden="true"/>View form summary</button>
          <button type="button" onClick={()=>moveTo(previewsRef.current)}><Mail size={18} aria-hidden="true"/>Email previews</button>
          <button type="button" onClick={()=>moveTo(historyRef.current)}><History size={18} aria-hidden="true"/>Reminder history</button>
          <button type="button" className="mn-primary" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={18} aria-hidden="true"/>{loading?"Refreshing…":"Refresh status"}</button>
        </div>
        <p id="mn-control-limit" className="mn-note">Enable and test-email controls are not connected to an authorized management API yet. They cannot send or activate reminders from this page. Form summary is an aggregate, not a list of eligible recipients.</p>
      </section>
    </div>
    <div className="mn-grid">
      <section ref={previewsRef} tabIndex={-1} className="mn-panel" aria-label="Email previews">
        <div className="mn-panel-head"><Mail size={24} aria-hidden="true"/><div><h3>Reminder letters</h3><p>Preview the same bilingual message used by the automated email service.</p></div></div>
        {data?.previews?.length?<><label className="mn-filter">Letter type <select value={letterIndex} onChange={e=>{setLetterIndex(Number(e.target.value));setCopyStatus("");}}>{data.previews.map((_,i)=><option value={i} key={i}>{previewNames[i]||"Reminder "+(i+1)}</option>)}</select></label>
          <article className="mn-letter" aria-label="Reminder letter preview">
            <header><Mail size={21} aria-hidden="true"/><div><strong>Anjuman-e-Araian Faisalabad</strong><small>Membership follow-up · Sample preview</small></div></header>
            <div className="mn-letter-body"><div className="mn-letter-subject"><small>Subject / عنوان</small><strong dir="auto">{data.reminderSubject||"Subject unavailable"}</strong></div>
            {letter?.split("\n\n").map((line,j)=>line==="https://anjumanearaian.org/member/register"?<div className="mn-letter-link" key={j}><a href={line} target="_blank" rel="noopener noreferrer">Open membership application / درخواست کھولیں</a><small>{line}</small></div>:<p key={j} dir="auto">{line}</p>)}
            <footer>Anjuman-e-Araian Faisalabad</footer></div>
          </article>
          <div className="mn-actions"><button type="button" disabled={!letter} onClick={()=>void copyLetter()}>Copy reminder letter</button><button type="button" disabled={loading} onClick={()=>{setCopyStatus("");void refresh();}}>Refresh preview</button></div>
          <p role="status" className="mn-subtitle">{copyStatus}</p><p className="mn-note">This is a generic sample, not an applicant's personal letter. The 34% example is illustrative. Preview and copy do not send email.</p>
        </>:<p className="mn-empty">No email previews available.</p>}
      </section>
      <section ref={stagesRef} tabIndex={-1} className="mn-panel" aria-label="Registration outcomes">
        <div className="mn-panel-head"><ClipboardList size={24} aria-hidden="true"/><div><h3>Registration outcomes</h3><p>Saved membership forms by stage and payment status.</p></div></div>
        {data?.stages?.length?<div className="mn-table-wrap"><table><thead><tr><th scope="col">Stage</th><th scope="col">Payment</th><th scope="col" className="mn-count">Count</th></tr></thead><tbody>{data.stages.map(row=><tr key={row.stage+":"+row.payment}><td>{row.stage}</td><td>{row.payment}</td><td className="mn-count">{count(row.count)}</td></tr>)}</tbody></table></div>:<p className="mn-empty">{data?.stages?"No stages recorded.":"Stage data unavailable."}</p>}
        {stageCount!==undefined&&stageCount>0&&<div className="mn-breakdown" aria-label="Form stage proportions">{Array.from(new Set(data?.stages?.map(row=>row.stage)||[])).map(stage=>{const n=stageTotal(stage.toLowerCase())||0;return <div key={stage}><div className="mn-row"><span>{stage}</span><strong>{count(n)} · {(100*n/stageCount).toFixed(1)}%</strong></div><div className="mn-track" aria-hidden="true"><div style={{width:(100*n/stageCount)+"%"}}/></div></div>})}</div>}
        <h4 className="mn-subtitle">Overall draft status (separate grouping)</h4>
        {data?.completion?.length?data.completion.map(row=><div className="mn-row" key={row.status}><span>{row.status}</span><strong>{count(row.count)}</strong></div>):<p className="mn-empty">No completion totals available.</p>}
      </section>
    </div>
    <section ref={historyRef} tabIndex={-1} className="mn-panel" style={{marginBottom:15}} aria-label="Reminder history">
      <div className="mn-panel-head"><History size={24} aria-hidden="true"/><div><h3>Reminder history &amp; delivery outcomes</h3><p>Recorded attempts, not inferred inbox deliveries.</p></div></div>
      <label className="mn-filter">Filter recent outcomes <select value={historyFilter} onChange={e=>setHistoryFilter(e.target.value)}><option value="all">All outcomes</option>{historyOptions.map(value=><option key={value} value={value}>{outcomeLabel(value)}</option>)}</select></label>
      {data?.history==null?<p className="mn-empty">{data?"History requires the registration ledger upgrade.":"History unavailable."}</p>:!filteredHistory?.length?<p className="mn-empty">No outcomes in this selection.</p>:<div className="mn-table-wrap"><table><thead><tr><th scope="col">Attempt (PKT)</th><th scope="col">Outcome</th><th scope="col" className="mn-count">Count</th></tr></thead><tbody>{filteredHistory?.map((row,i)=><tr key={i}><td>{new Date(row.attempted).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})}</td><td>{outcomeLabel(row.outcome)}</td><td className="mn-count">{count(row.count)}</td></tr>)}</tbody></table></div>}
      <div className="mn-grid" style={{margin:"15px 0 0"}}>
        {([{title:"Registration reminder outcomes",rows:data?.registration},{title:"Profile reminder outcomes",rows:data?.profile}]).map(({title,rows})=><div key={title} className="mn-panel"><h3>{title}</h3>{rows==null?<p className="mn-empty">{rows===null?"Ledger is awaiting installation.":"Unavailable."}</p>:rows.length?rows.map(row=><div className="mn-row" key={row.outcome}><span>{outcomeLabel(row.outcome)}</span><strong>{count(row.count)}</strong></div>):<p className="mn-empty">No attempts recorded.</p>}</div>)}
      </div>
      {data?.evidence&&<p className="mn-note">{data.evidence}</p>}
    </section>
    <div className="mn-footer"><Info size={19} aria-hidden="true"/><div><strong>Reminder schedule:</strong> Daily at 09:00 Pakistan time. <strong>Frequency:</strong> Up to two attempts per account, at least ten days apart. The schedule is configured in code; actual execution requires recorded evidence.</div></div>
  </section>;
}
