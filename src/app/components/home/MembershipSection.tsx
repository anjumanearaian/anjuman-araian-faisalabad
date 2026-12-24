import { usePageText } from "../../lib/siteContentStore";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import logo from "../../../imports/logo.png";
import { optimizedImageUrl } from "../../lib/imageOptimization";
import { fetchHomepageStatistics, fetchMemberDirectory, type DirectoryMember, type MemberDirectorySummary } from "../../lib/memberDirectoryStore";
import { membershipLabel } from "../../lib/membershipCategory";
import LiveNumber from "./LiveNumber";
import { fetchSiteSettings, getSiteSettings, subscribeSiteSettings, type MembershipTier } from "../../lib/settingsStore";

const REFRESH_MS = 20_000;
const CARD_MS = 5_000;
const REQUEST_MS = 10_000;

/** A request that never answers is cancelled, so it cannot stop later refreshes. */
function withTimeout<T>(start: (signal: AbortSignal) => Promise<T>) {
  return new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => { controller.abort(); reject(new Error("Request timed out")); }, REQUEST_MS);
    start(controller.signal).then(resolve, reject).finally(() => window.clearTimeout(timer));
  });
}

/** Settings hold fees as text such as "Rs. 3,000 once"; the amount is shown as a live number. */
function Fee({ tier, active, ready }: { tier: MembershipTier; active: boolean; ready: boolean }) {
  const amount = Number(String(tier.fee || "").match(/Rs\.?\s*([\d,]+)/i)?.[1]?.replace(/,/g, ""));
  return <strong>{amount > 0 ? <LiveNumber value={amount} active={active} ready={ready} prefix="Rs " /> : tier.fee}</strong>;
}

function shuffled<T>(items: T[]) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function loadImage(url: string) {
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(url);
    image.onerror = reject;
    image.src = url;
  });
}

const loadPhoto = (src: string) => loadImage(optimizedImageUrl(src, 320)).catch(() => loadImage(src)).catch(() => null);

type ShownCard = { member: DirectoryMember; photo: string };

// GOV-03/09/14: live member counts and fees in one place, with a sample card.
// The card shows only members the server marks canShareProfile: approved, adult,
// complete records whose owner allows a public profile. Contact details are never used.
export default function MembershipSection() {
  const t = usePageText("home");
  const settings = useSyncExternalStore(subscribeSiteSettings, getSiteSettings, getSiteSettings);
  const section = useRef<HTMLElement>(null);
  const queue = useRef<DirectoryMember[]>([]);
  const [stats, setStats] = useState<MemberDirectorySummary | null>(null);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [feesReady, setFeesReady] = useState(false);
  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [card, setCard] = useState<ShownCard | null>(null);
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const node = section.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px" });
    observer.observe(node);
    // Numbers start rolling only once the section is really on screen.
    const onScreen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); onScreen.disconnect(); } }, { rootMargin: "0px 0px -25% 0px" });
    onScreen.observe(node);
    return () => { observer.disconnect(); onScreen.disconnect(); };
  }, []);

  // Counts and fees load with the page, then refresh every 20 seconds while the section is
  // in view, and at once when the visitor comes back to the tab. A failed request keeps the
  // last known values and is tried again on the next round.
  useEffect(() => {
    let live = true;
    let busy = false;
    const refresh = async () => {
      if (busy || document.hidden) return;
      busy = true;
      await Promise.all([
        withTimeout((signal) => fetchHomepageStatistics({ cache: "no-store", signal })).then((next) => { if (live && Number.isFinite(next?.approvedMembers)) setStats(next); }).catch(() => { /* keep the last known counts */ }),
        withTimeout(() => fetchSiteSettings({ throwOnError: true })).then(() => { if (live) setFeesReady(true); }).catch(() => { /* keep the last known fees */ }),
      ]);
      busy = false;
    };
    void refresh();
    if (!visible) return () => { live = false; };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [visible]);

  // The directory is requested only when a visitor reaches this section.
  useEffect(() => {
    if (!visible || members.length) return;
    let live = true;
    fetchMemberDirectory()
      .then((result) => { if (live) setMembers(result.members.filter((member) => member.canShareProfile === true && member.photoUrl)); })
      .catch(() => { /* the sample card stays */ });
    return () => { live = false; };
  }, [visible, members.length]);

  useEffect(() => {
    if (!visible || !members.length || (card && !playing)) return;
    let live = true;
    let timer = 0;
    const showNext = async () => {
      for (let tries = 0; live && tries < members.length * 2; tries++) {
        if (!queue.current.length) queue.current = shuffled(members);
        const member = queue.current.pop()!;
        if (member.id === card?.member.id) continue; // never repeat the card on screen
        const photo = await loadPhoto(member.photoUrl!);
        if (photo) { if (live) setCard({ member, photo }); return; }
      }
    };
    timer = window.setTimeout(showNext, card ? CARD_MS : 0);
    return () => { live = false; window.clearTimeout(timer); };
  }, [visible, members, card, playing]);

  const lifetime = settings.membershipTiers?.find((tier) => tier.type === "life");
  const annual = settings.membershipTiers?.find((tier) => tier.type === "ordinary");
  const counts: Array<[number | undefined, string, string]> = [
    [stats?.approvedMembers, "Approved Members", "/members"],
    [stats?.menMembers, "Men's Wing", "/members?cell=male"],
    [stats?.womenMembers, "Women's Wing", "/members?cell=women"],
    [stats?.lifeMembers, "Lifetime Members", "/members?type=life"],
  ];

  return <section className="home-membership" aria-labelledby="home-membership-title" ref={section}>
    <svg className="home-membership__curve" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40C420 -20 940 100 1440 20V90H0Z" fill="#d1a84b" />
      <path d="M0 54C420 -4 940 112 1440 34V90H0Z" fill="#123f29" />
    </svg>
    <div className="home-shell">
      <div className="home-membership__counts">
        {counts.map(([value, label, to]) => <Link to={to} key={label}><strong>{value === undefined ? "–" : <LiveNumber value={value} active={seen} />}</strong><span>{label}</span></Link>)}
      </div>
      <div className="home-membership__grid">
        <div>
          <h2 id="home-membership-title">{t.join_heading}</h2>
          <div className="home-membership__fees">
            {lifetime && <p className="home-membership__fee home-membership__fee--gold"><Fee tier={lifetime} active={seen} ready={feesReady} />Lifetime member, paid once</p>}
            {annual && <p className="home-membership__fee"><Fee tier={annual} active={seen} ready={feesReady} />Annual member, each year</p>}
          </div>
          <Link className="home-membership__button" to="/member/register">{t.join_button}</Link>
        </div>
        <div className="home-membership__side">
          <div className="home-membership__card">
            <div className="home-membership__card-top"><img src={logo} alt="" width={56} height={56} loading="lazy" /><span>Anjuman-e-Araian Faisalabad</span></div>
            <div className="home-membership__card-body" key={card?.member.id || "sample"}>
              {card ? <img className="home-membership__photo" src={card.photo} alt="" width={104} height={124} /> : <div className="home-membership__photo">Your photo</div>}
              <p><strong>{card ? card.member.fullName : "Your name"}</strong>{membershipLabel(card ? card.member.membershipType : "life")}{card?.member.leadershipRole && <small>{card.member.leadershipRole}</small>}</p>
            </div>
          </div>
          <p className="home-membership__note">Your own digital card, checked by QR code.
            {members.length > 1 && <button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? "Pause cards" : "Play cards"}</button>}</p>
        </div>
      </div>
    </div>
  </section>;
}
