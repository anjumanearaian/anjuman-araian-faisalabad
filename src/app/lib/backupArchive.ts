// AEA-BK-03 / GOV-05/09/11. Pure archive helpers (no DOM, no network) shared by the Admin Panel
// and the restore tests. The archive is a plain POSIX ustar file of age-encrypted parts.
const enc = new TextEncoder();

function octal(value: number, length: number) {
  return enc.encode(value.toString(8).padStart(length - 1, "0") + "\0");
}

export function cipherFileName(partName: string) {
  return partName.replace(/\//g, "__") + ".age";
}

export function tarChunks(entries: { name: string; data: Uint8Array }[], mtime = Math.floor(Date.now() / 1000)): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  for (const { name, data } of entries) {
    if (!/^[A-Za-z0-9._-]{1,99}$/.test(name)) throw Error("unsafe archive name");
    const h = new Uint8Array(512);
    h.set(enc.encode(name), 0);
    h.set(octal(0o600, 8), 100);
    h.set(octal(0, 8), 108);
    h.set(octal(0, 8), 116);
    h.set(octal(data.length, 12), 124);
    h.set(octal(mtime, 12), 136);
    h.set(enc.encode("        "), 148);
    h[156] = 0x30; // regular file
    h.set(enc.encode("ustar\0"), 257);
    h.set(enc.encode("00"), 263);
    let sum = 0;
    for (const b of h) sum += b;
    h.set(enc.encode(sum.toString(8).padStart(6, "0") + "\0 "), 148);
    chunks.push(h, data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) chunks.push(new Uint8Array(pad));
  }
  chunks.push(new Uint8Array(1024));
  return chunks;
}

export function parseTar(buf: Uint8Array) {
  const out: { name: string; data: Uint8Array }[] = [];
  const dec = new TextDecoder();
  for (let off = 0; off + 512 <= buf.length; ) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = dec.decode(h.subarray(0, 100)).replace(/\0.*$/s, "");
    const size = parseInt(dec.decode(h.subarray(124, 136)).replace(/\0.*$/s, "").trim() || "0", 8);
    if (!Number.isSafeInteger(size) || size < 0 || off + 512 + size > buf.length) throw Error("corrupt archive");
    out.push({ name, data: buf.subarray(off + 512, off + 512 + size) });
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

export function checksumsText(entries: { name: string; sha256: string }[]) {
  return entries.map((e) => `${e.sha256}  ${e.name}`).join("\n") + "\n";
}

export const RESTORE_INSTRUCTIONS = `ANJUMAN-E-ARAIAN FAISALABAD - ENCRYPTED COMPLETE BACKUP (AEA-BK-03)

This file contains the complete website database: members, historical members, finance,
payments and receipts, matrimonial, business directory, admin accounts, content, audit logs,
uploaded photos and documents (stored in the database), schema, functions, triggers, RLS
policies and migration history. Every part is encrypted with age to the owner's offline key.
Without the private key (AGE-SECRET-KEY-1...) the contents cannot be read.

Keep at least two copies (for example E:\\Anjuman-Backup and one offline drive).
Never share or upload the private key.

VERIFY (no key needed):  Admin Panel > Backup > Verify Backup File
TEST RESTORE (isolated, never production), from the repository folder scripts/recovery:
  npm ci
  set PGDATABASE=aea_restore_test      (an EMPTY local PostgreSQL 17 database)
  node direct-restore.mjs <this-file> <identity.txt> report.json
The report must say VERIFIED PASS. Website source code for the same release is listed in
receipt.json (GitHub commit). A production restore always needs a fresh safety backup,
a comparison report and explicit Super Admin authorization.
`;
