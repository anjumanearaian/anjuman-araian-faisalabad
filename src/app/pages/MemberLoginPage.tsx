import { Link, useNavigate } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { useMember } from "../context/MemberContext";

const GREEN = "#1a4d2e";

export function MemberLoginPage() {
  const navigate = useNavigate();
  const { acceptSession } = useMember();
  return <div>
    <PageHeader title="Member Login" subtitle="Sign in with Google or with a code sent to your email" breadcrumb={["Home", "Member Portal", "Login"]} />
    <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 24px", background: "#f8f5ef" }}>
      <div style={{ background: "white", borderRadius: 16, padding: "clamp(22px,6vw,40px)", width: "100%", maxWidth: 440, boxShadow: "0 8px 40px rgba(0,0,0,.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 26 }}><div style={{ width: 64, height: 64, borderRadius: "50%", background: GREEN, color: "#c8a04a", display: "grid", placeItems: "center", margin: "0 auto 14px", fontSize: 28, fontWeight: 700 }}>ع</div><h2 style={{ color: GREEN, margin: "0 0 6px", fontSize: 22 }}>Member Portal</h2><p style={{ color: "#777", margin: 0, fontSize: 14 }}>One verified email. No password to remember.</p></div>
        <PasswordlessSignIn onAuthenticated={(session) => { acceptSession(session); navigate(session.member ? "/member/portal" : "/member/register"); }} />
        <div style={{ marginTop: 22, background: "#f8f5ef", borderRadius: 9, padding: 14, fontSize: 15, color: "#33413a", lineHeight: 1.65 }}>
          <strong style={{ color: GREEN }}>Already an Existing / Lifetime Member?</strong><br />
          Use the email that the Anjuman office has for you. Your member page then opens by itself. If the office has no email or an old one, please ask it to correct your record first. Do not fill in a second membership form.
        </div>
        <div style={{ marginTop: 10, background: "#f8f5ef", borderRadius: 9, padding: 14, fontSize: 15, color: "#33413a" }}>New applicant? <Link to="/member/register" style={{ color: GREEN, fontWeight: 700 }}>Start membership registration</Link>.</div>
      </div>
    </div>
  </div>;
}
