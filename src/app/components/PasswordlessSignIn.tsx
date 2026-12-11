import { useEffect, useRef, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { apiClient } from "../lib/apiClient";

const GREEN = "#1a4d2e";
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

async function authRequest<T>(endpoint: string, body: object): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 30000);
  try {
    return await apiClient<T>(endpoint, { method: "POST", body: JSON.stringify(body), signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The server is taking too long. Check your inbox before requesting another code, or try again shortly.");
    throw error;
  } finally { window.clearTimeout(timer); }
}

type Session = {
  token: string;
  user: { id: string; email: string; name?: string };
  member?: any;
};

export function PasswordlessSignIn({ onAuthenticated, compact = false }: { onAuthenticated: (session: Session) => void; compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const googleRef = useRef<HTMLDivElement>(null);

  const finish = (session: Session) => {
    if (!session || typeof session.token !== "string" || !session.token || !session.user?.email) throw new Error("The server returned an incomplete login session. Please try again.");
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

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const render = () => {
      if (!window.google?.accounts?.id || !googleRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async ({ credential }: { credential: string }) => {
          try {
            setBusy(true); setError("");
            finish(await authRequest<Session>("/auth/google", { credential }));
          } catch (e: any) { setError(e.message || "Google sign-in failed"); }
          finally { setBusy(false); }
        },
      });
      window.google.accounts.id.renderButton(googleRef.current, { theme: "outline", size: "large", width: compact ? 320 : 360, text: "continue_with" });
    };
    if (window.google?.accounts?.id) { render(); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.defer = true; script.onload = render;
    script.onerror = () => setError("Google sign-in could not load. You can use email verification instead.");
    document.head.appendChild(script);
    return () => { script.onload = null; script.onerror = null; };
  }, [compact]);

  const requestCode = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) { setError("Please enter your email address."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await authRequest<{ message: string }>("/auth/email/request-otp", { email: normalizedEmail });
      setSent(true); setCode(""); setResendIn(60);
      setNotice("Your email was accepted for sending. Check your inbox and spam folder. Use the latest code within 10 minutes.");
    } catch (e: any) { setError(e.message || "Could not send code"); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) { setError("Please enter your email address."); return; }
    if (code.length !== 6) { setError("Please enter the 6-digit verification code."); return; }
    setBusy(true); setError("");
    try {
      finish(await authRequest<Session>("/auth/email/verify-otp", { email: normalizedEmail, code }));
    } catch (e: any) { setError(e.message || "Code verification failed"); }
    finally { setBusy(false); }
  };

  const input: React.CSSProperties = { width: "100%", padding: "12px 14px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, boxSizing: "border-box" };

  return (
    <div>
      {GOOGLE_CLIENT_ID && <><div ref={googleRef} style={{ display: "flex", justifyContent: "center", minHeight: 44 }} /><div style={{ display: "flex", alignItems: "center", gap: 10, color: "#9ca3af", fontSize: 12, margin: "18px 0" }}><span style={{ height: 1, background: "#e5e7eb", flex: 1 }} />OR USE EMAIL OTP<span style={{ height: 1, background: "#e5e7eb", flex: 1 }} /></div></>}

      {error && <p role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: 10, borderRadius: 7, fontSize: 13, lineHeight: 1.5 }}>{error}</p>}
      {notice && <p style={{ background: "#f0fdf4", color: "#166534", padding: 10, borderRadius: 7, fontSize: 13, lineHeight: 1.5 }}>{notice}</p>}

      <label style={{ color: GREEN, display: "block", fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Email address</label>
      <div style={{ position: "relative" }}><Mail size={17} color="#9ca3af" style={{ position: "absolute", left: 13, top: 13 }} /><input style={{ ...input, paddingLeft: 40 }} type="email" value={email} disabled={sent || busy} onChange={(e) => setEmail(e.target.value)} placeholder="Gmail, Hotmail, Yahoo or any email" autoComplete="email" /></div>

      {sent && <><label style={{ color: GREEN, display: "block", fontWeight: 700, fontSize: 13, margin: "14px 0 6px" }}>6-digit verification code</label><input style={{ ...input, letterSpacing: 8, textAlign: "center", fontSize: 20 }} inputMode="numeric" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }} placeholder="000000" autoComplete="one-time-code" /></>}

      <button type="button" disabled={busy || !email.trim() || (sent && code.length !== 6)} onClick={sent ? verify : requestCode} style={{ width: "100%", marginTop: 16, padding: 13, border: 0, borderRadius: 8, background: GREEN, color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><ShieldCheck size={17} />{busy ? "Please wait…" : sent ? "Verify and Continue" : "Send Login Code"}</button>

      {sent && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}><button type="button" disabled={busy || resendIn > 0} onClick={requestCode} style={{ border: "1px solid #d7e2db", borderRadius: 7, background: "white", color: resendIn > 0 ? "#9ca3af" : GREEN, padding: 9, cursor: busy || resendIn > 0 ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 12 }}>{resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}</button><button type="button" disabled={busy} onClick={() => { setSent(false); setCode(""); setNotice(""); setError(""); setResendIn(0); }} style={{ border: 0, borderRadius: 7, background: "#f5f7f5", color: GREEN, padding: 9, cursor: busy ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 12 }}>Use another email</button></div>}

      <p style={{ color: "#6b7280", fontSize: 12, lineHeight: 1.6, marginBottom: 0 }}>No password required. A verified login is reused across membership, matrimonial and other member services on this device.</p>
    </div>
  );
}
