// GOV-01/14: the "Continue with Google" button for members and for the office. It shows only when Google sign-in is set up on the server.
import { useEffect, useRef, useState } from "react";

let clientId: Promise<string> | null = null;
const askClientId = () => (clientId ??= fetch("/api/__proxy__auth__google__config").then((r) => (r.ok ? r.json() : null)).then((d) => String(d?.clientId || "")).catch(() => { clientId = null; return ""; }));
let script: Promise<void> | null = null;
const loadGoogle = () => (script ??= new Promise<void>((ok, no) => {
  if (window.google?.accounts?.id) return ok();
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = () => ok(); s.onerror = () => { script = null; s.remove(); no(new Error("Google could not be reached.")); }; document.head.appendChild(s);
}));

export function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const box = useRef<HTMLDivElement>(null), latest = useRef(onCredential), [ready, setReady] = useState(false); latest.current = onCredential;
  useEffect(() => { let live = true;
    askClientId().then(async (id) => { if (!id || !live) return; await loadGoogle(); if (!live || !box.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: id, callback: ({ credential }: { credential: string }) => latest.current(credential) });
      window.google.accounts.id.renderButton(box.current, { theme: "outline", size: "large", width: Math.min(360, Math.max(220, box.current.parentElement?.clientWidth || 320)), text: "continue_with" }); setReady(true);
    }).catch(() => { /* The email way below still works. */ });
    return () => { live = false; }; }, []);
  return <div><div ref={box} style={{ display: "flex", justifyContent: "center", minHeight: ready ? 44 : 0 }} />{ready && <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#4a584f", fontSize: 14, margin: "16px 0" }}><span style={{ height: 1, background: "#d5ddd8", flex: 1 }} />or<span style={{ height: 1, background: "#d5ddd8", flex: 1 }} /></div>}</div>;
}
