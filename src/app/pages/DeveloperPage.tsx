// About the Developer — credit for the people who built and maintain this platform.
import { Link } from "react-router";
import { DEVELOPER } from "../lib/developer";

const GREEN = "#1a4d2e", GOLD = "#c8a45d";

export function DeveloperPage() {
  return <div style={{ background: "#faf8f3", minHeight: "70vh", padding: "48px 16px" }}>
    <article style={{ maxWidth: 820, margin: "0 auto", background: "white", borderRadius: 16, padding: "32px 24px", boxShadow: "0 8px 30px rgba(0,0,0,.06)", borderTop: `5px solid ${GOLD}`, lineHeight: 1.75, fontSize: 17, color: "#333" }}>
      <p style={{ margin: 0, color: GOLD, fontWeight: 800, letterSpacing: ".08em", fontSize: 13 }}>ABOUT THE DEVELOPER</p>
      <h1 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 32, margin: "6px 0 18px" }}>{DEVELOPER.name}</h1>
      <p>The Anjuman-e-Araian Faisalabad digital platform — membership register, member cards, finance ledger, governance and meetings, business directory, matrimonial service and secure backups — was designed and developed by <strong>{DEVELOPER.name}</strong> of <strong>{DEVELOPER.company}</strong>.</p>
      <p>{DEVELOPER.company} works alongside <a href={DEVELOPER.publicationUrl} target="_blank" rel="noopener noreferrer" style={{ color: GREEN, fontWeight: 700 }}>{DEVELOPER.publication}</a>, its parent organisation and publication.</p>
      <h2 style={{ color: GREEN, fontSize: 22, marginTop: 28 }}>Services</h2>
      <ul style={{ paddingLeft: 22 }}>
        <li>Websites and web applications for associations, institutions and businesses</li>
        <li>Membership, finance and records databases</li>
        <li>Digital marketing, search visibility and social media presence</li>
        <li>Publications and communication through {DEVELOPER.publication}</li>
      </ul>
      <p>To have your own website, database or marketing work done, contact {DEVELOPER.company}{DEVELOPER.phone ? <> at <a href={"tel:" + DEVELOPER.phone.replace(/[^0-9+]/g, "")} style={{ color: GREEN, fontWeight: 700 }}>{DEVELOPER.phone}</a></> : <> through <a href={DEVELOPER.publicationUrl} target="_blank" rel="noopener noreferrer" style={{ color: GREEN, fontWeight: 700 }}>{DEVELOPER.publication}</a></>}.</p>
      <p style={{ marginTop: 28 }}><Link to="/" style={{ color: GREEN, fontWeight: 700 }}>← Back to Anjuman-e-Araian Faisalabad</Link></p>
    </article>
  </div>;
}
