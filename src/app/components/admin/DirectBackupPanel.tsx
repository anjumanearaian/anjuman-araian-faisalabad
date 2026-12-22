import { useEffect, useRef, useState } from "react";
import { cipherFileName, tarChunks, parseTar, checksumsText, RESTORE_INSTRUCTIONS } from "../../lib/backupArchive";

// AEA-BK-03 / GOV-01/05/09/11/12. One-click encrypted complete backup for the Super Admin.
// The server encrypts every part to the owner's offline public key; this browser only
// joins ciphertext into one .aea.tar file. A downloaded file is not a restore certification.
type Status = { enabled: boolean; keyFingerprint: string | null; commit: string | null; deployment: string | null };
type HistoryItem = { file: string; size: number; sha256: string; createdAt: string; commit: string | null; consistent: boolean };
const HISTORY_KEY = "aea_direct_backup_history_v1";
const REPO = "https://github.com/anjumanearaian/anjuman-araian-faisalabad";

const token = () => sessionStorage.getItem("araian_admin_token") || "";
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (data: Uint8Array) => hex(await crypto.subtle.digest("SHA-256", data as BufferSource));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mb = (n: number) => (n / 1048576).toFixed(1) + " MB";

async function call(path: string, body?: unknown, binary = false, attempt = 0): Promise<any> {
  // Nested API paths must use the site's /api/__proxy__ convention on Vercel (e.g. /api/__proxy__direct-backup__start).
  const res = await fetch(path ? "/api/__proxy__direct-backup__" + path.replace(/^\//, "") : "/api/direct-backup", {
    method: body === undefined ? "GET" : "POST", cache: "no-store", credentials: "same-origin",
    headers: { Authorization: "Bearer " + token(), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 5) {
    const wait = Number(res.headers.get("Retry-After")) * 1000 || 4000 * (attempt + 1);
    await sleep(Math.min(wait, 65000));
    return call(path, body, binary, attempt + 1);
  }
  if (!res.ok) {
    const msg = await res.json().then((j) => j?.error).catch(() => null);
    throw Error(msg || (res.status === 401 || res.status === 403 ? "Super Admin session required. Sign in again." : "Backup request failed."));
  }
  return binary ? { data: new Uint8Array(await res.arrayBuffer()), headers: res.headers } : res.json();
}

function readHistory(): HistoryItem[] {
  try { const v = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); return Array.isArray(v) ? v.slice(0, 20) : []; } catch { return []; }
}

export function DirectBackupPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; bytes: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>(readHistory);
  const cancel = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { call("").then(setStatus).catch(() => setStatus({ enabled: false, keyFingerprint: null, commit: null, deployment: null })); }, []);

  async function createBackup() {
    if (!window.confirm("Create and download a complete encrypted backup now?\n\nIt includes all members, finance, matrimonial, photos and documents. Keep this browser tab open until the download starts (about 5–10 minutes).")) return;
    setBusy(true); setNotice(""); cancel.current = false;
    try {
      const start = await call("/start", {});
      const total = start.parts.length;
      const files: { name: string; data: Uint8Array }[] = [];
      const done: unknown[] = [];
      let bytes = 0;
      setProgress({ done: 0, total, bytes: 0 });
      for (const { part, sig } of start.parts) {
        if (cancel.current) throw Error("Backup cancelled. No file was saved.");
        const t0 = Date.now();
        const { data, headers } = await call("/part", { backupId: start.ticket.backupId, part, sig }, true);
        const plainSha256 = headers.get("X-AEA-Plain-SHA256") || "";
        files.push({ name: cipherFileName(part.name), data });
        done.push({ part, sig, plainSha256, cipherSha256: await sha256(data) });
        bytes += data.length;
        setProgress({ done: done.length, total, bytes });
        await sleep(Math.max(0, 900 - (Date.now() - t0))); // stay below the site-wide rate limit
      }
      const fin = await call("/finish", { ticket: start.ticket, ticketSig: start.ticketSig, parts: done }, true);
      const consistent = fin.headers.get("X-AEA-Consistent") === "true";
      const createdAt = new Date().toISOString();
      const receipt = { task: "AEA-BK-03", backupId: start.ticket.backupId, createdAt, commit: start.commit, deployment: start.deployment,
        source: start.commit ? `${REPO}/archive/${start.commit}.zip` : null, parts: total, consistent,
        keyFingerprint: status?.keyFingerprint || null, restoreTest: "pending" };
      const entries = [
        { name: "RESTORE-INSTRUCTIONS.txt", data: new TextEncoder().encode(RESTORE_INSTRUCTIONS) },
        { name: "receipt.json", data: new TextEncoder().encode(JSON.stringify(receipt, null, 2)) },
        { name: "manifest.json.age", data: fin.data }, ...files,
      ];
      const sums = await Promise.all(entries.filter((e) => e.name.endsWith(".age")).map(async (e) => ({ name: e.name, sha256: await sha256(e.data) })));
      entries.push({ name: "checksums.sha256", data: new TextEncoder().encode(checksumsText(sums)) });
      const blob = new Blob(tarChunks(entries) as BlobPart[], { type: "application/x-tar" });
      const file = `AEA-Complete-Backup-${createdAt.replace(/[:.]/g, "-")}.aea.tar`;
      const fileSha = await sha256(new Uint8Array(await blob.arrayBuffer()));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = file; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      const item = { file, size: blob.size, sha256: fileSha, createdAt, commit: start.commit, consistent };
      const next = [item, ...readHistory()].slice(0, 20);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* history is optional */ }
      setHistory(next);
      setNotice(consistent
        ? `Saved ${file} (${mb(blob.size)}). Move it to E:\\Anjuman-Backup. SHA-256: ${fileSha}. Restore test is still required.`
        : `Saved ${file}, but records changed while it was being made. Run Create Complete Backup again during a quiet time.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Backup failed. No file was saved.");
    } finally { setBusy(false); setProgress(null); }
  }

  async function verifyFile(f: File | undefined) {
    if (!f) return;
    setBusy(true); setNotice("");
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const entries = parseTar(buf);
      const sums = new TextDecoder().decode(entries.find((e) => e.name === "checksums.sha256")?.data);
      const expected = new Map(sums.trim().split("\n").map((l) => l.split("  ")).map(([h, n]) => [n, h]));
      const encrypted = entries.filter((e) => e.name.endsWith(".age"));
      let bad = 0;
      for (const e of encrypted) if (expected.get(e.name) !== await sha256(e.data)) bad++;
      const ok = encrypted.length > 0 && bad === 0 && expected.size === encrypted.length && entries.some((e) => e.name === "manifest.json.age");
      const fileSha = await sha256(buf);
      const known = readHistory().find((h) => h.sha256 === fileSha);
      setNotice(ok
        ? `Verified: ${encrypted.length} encrypted parts intact. SHA-256 ${fileSha}${known ? " matches the backup created " + new Date(known.createdAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" }) : ""}. Contents can only be read with the offline private key.`
        : `NOT VALID: ${bad} damaged or missing part(s). Do not rely on this file.`);
    } catch { setNotice("NOT VALID: this is not a readable AEA backup file."); }
    finally { setBusy(false); if (fileInput.current) fileInput.current.value = ""; }
  }

  const button = { minHeight: 44, padding: "6px 10px", border: "1px solid #1a4d2e", borderRadius: 6, background: "#fff", color: "#1a4d2e", fontWeight: 600, cursor: "pointer" } as const;
  const primary = { ...button, background: "#1a4d2e", color: "#fff" };
  return <section aria-label="Complete encrypted backup" style={{ display: "grid", gap: 8, border: "1px solid #ddd", borderRadius: 8, padding: 8 }}>
    <strong style={{ color: "#1a4d2e" }}>Complete Backup</strong>
    {status && !status.enabled && <small>One-click backup is not switched on yet. The owner's encryption public key must be configured first.</small>}
    {status?.enabled && <>
      <button type="button" style={primary} disabled={busy} onClick={createBackup}>
        {progress ? `Backing up… ${progress.done}/${progress.total} (${mb(progress.bytes)})` : "Create & Download Complete Backup"}
      </button>
      {progress && <>
        <progress max={progress.total} value={progress.done} style={{ width: "100%" }} aria-label="Backup progress" />
        <button type="button" style={button} onClick={() => { cancel.current = true; }}>Cancel</button>
      </>}
      {status.keyFingerprint && <small>Encryption key fingerprint: <code>{status.keyFingerprint}</code></small>}
    </>}
    {status?.commit && <a style={{ ...button, textAlign: "center", textDecoration: "none", lineHeight: "30px" }} href={`${REPO}/archive/${status.commit}.zip`} rel="noreferrer">Download Website Backup (source code)</a>}
    <button type="button" style={button} disabled={busy} onClick={() => fileInput.current?.click()}>Verify Backup File</button>
    <input ref={fileInput} type="file" accept=".tar,.aea.tar" hidden onChange={(e) => verifyFile(e.target.files?.[0])} />
    {history.length > 0 && <details>
      <summary style={{ cursor: "pointer", fontSize: 12 }}>Backup history on this device ({history.length})</summary>
      {history.map((h) => <div key={h.sha256} style={{ borderTop: "1px solid #eee", padding: "6px 0", fontSize: 11, wordBreak: "break-all" }}>
        <div>{new Date(h.createdAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} · {mb(h.size)} {h.consistent ? "" : "· re-run advised"}</div>
        <div>{h.file}</div><div>SHA-256 {h.sha256}</div>
      </div>)}
    </details>}
    <small>Downloaded backups stay encrypted. Restore testing is done offline with the private key.</small>
    {notice && <small role="status" style={{ wordBreak: "break-word" }}>{notice}</small>}
  </section>;
}
