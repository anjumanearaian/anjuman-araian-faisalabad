import { useEffect, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { apiClient } from "../lib/apiClient";
import { GoogleButton } from "./GoogleButton";

const GREEN = "#1a4d2e";

type Session = {
  token: string;
  user: { id: string; email: string; name?: string };
  member?: any;
};

export function PasswordlessSignIn({ onAuthenticated }: { onAuthenticated: (session: Session) => void; compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendIn, setResendIn] = useState(0);

  const finish = (session: Session) => {
    localStorage.setItem("araian_member_token", session.token);
    localStorage.setItem("araian_verified_email", session.user.email);
    window.dispatchEvent(new CustomEvent("araian-member-session", { detail: session }));
    onAuthenticated(session);
  };

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  const withGoogle = async (credential: string) => {
    setBusy(true); setError("");
    try { finish(await apiClient<Session>("/auth/google", { method: "POST", body: JSON.stringify({ credential }) })); }
    catch (e: any) { setError(e.message || "Google sign-in failed"); }
    finally { setBusy(false); }
  };

  const requestCode = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) { setError("Please enter your email address."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const data = await apiClient<{ message: string; devOtp?: string }>("/auth/email/request-otp", { method: "POST", body: JSON.stringify({ email: normalizedEmail }) });
      setSent(true); setCode(""); setResendIn(60);
      setNotice(data.devOtp ? `Development code: ${data.devOtp}` : "A new 6-digit code has been sent. Use the latest email; the code expires in 10 minutes.");
    } catch (e: any) { setError(e.message || "Could not send code"); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) { setError("Please enter your email address."); return; }
    if (code.length !== 6) { setError("Please enter the 6-digit verification code."); return; }
    setBusy(true); setError("");
    try {
      finish(await apiClient<Session>("/auth/email/verify-otp", { method: "POST", body: JSON.stringify({ email: normalizedEmail, code }) }));
    } catch (e: any) { setError(e.message || "Code verification failed"); }
    finally { setBusy(false); }
  };

  const input: React.CSSProperties = { width: "100%", minHeight: 48, padding: "12px 14px", border: "1px solid #9fb0a5", borderRadius: 8, fontSize: 16, color: "#1f2b24", boxSizing: "border-box" };

  return (
    <div>
      <GoogleButton onCredential={(credential) => void withGoogle(credential)} />

      {error && <p role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: 10, borderRadius: 7, fontSize: 15, lineHeight: 1.5 }}>{error}</p>}
      {notice && <p style={{ background: "#f0fdf4", color: "#166534", padding: 10, borderRadius: 7, fontSize: 15, lineHeight: 1.5 }}>{notice}</p>}

      <label style={{ color: GREEN, display: "block", fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Email address</label>
      <div style={{ position: "relative" }}><Mail size={17} color="#9ca3af" style={{ position: "absolute", left: 13, top: 15 }} /><input style={{ ...input, paddingLeft: 40 }} type="email" value={email} disabled={sent || busy} onChange={(e) => setEmail(e.target.value)} placeholder="Gmail, Hotmail, Yahoo or any email" autoComplete="email" /></div>

      {sent && <><label style={{ color: GREEN, display: "block", fontWeight: 700, fontSize: 15, margin: "14px 0 6px" }}>6-digit verification code</label><input style={{ ...input, letterSpacing: 8, textAlign: "center", fontSize: 20 }} inputMode="numeric" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }} placeholder="000000" autoComplete="one-time-code" /></>}

      <button type="button" disabled={busy || !email.trim() || (sent && code.length !== 6)} onClick={sent ? verify : requestCode} style={{ width: "100%", marginTop: 16, minHeight: 48, padding: 13, fontSize: 16, border: 0, borderRadius: 8, background: GREEN, color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><ShieldCheck size={17} />{busy ? "Please wait…" : sent ? "Verify and Continue" : "Send Login Code"}</button>

      {sent && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}><button type="button" disabled={busy || resendIn > 0} onClick={requestCode} style={{ border: "1px solid #d7e2db", borderRadius: 7, background: "white", color: resendIn > 0 ? "#5b665f" : GREEN, padding: 9, cursor: busy || resendIn > 0 ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 15, minHeight: 44 }}>{resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}</button><button type="button" disabled={busy} onClick={() => { setSent(false); setCode(""); setNotice(""); setError(""); setResendIn(0); }} style={{ border: 0, borderRadius: 7, background: "#f5f7f5", color: GREEN, padding: 9, cursor: busy ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 15, minHeight: 44 }}>Use another email</button></div>}

      <p style={{ color: "#4a584f", fontSize: 14, lineHeight: 1.6, marginBottom: 0 }}>No password is needed. You sign in once for membership, matrimonial and business on this phone or computer.</p>
    </div>
  );
}
