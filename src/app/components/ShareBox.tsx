// GOV-03/14: the same sharing tools under every post, event, album and interview: scan code, short link, social media and pictures.
import { useMemo, useState } from "react";
import { Check, Copy, Download, Facebook, ImageDown, MessageCircle, Share2, Twitter } from "lucide-react";
import { codeText } from "../../../backend/lib/shortCodes";
import { qrMatrix } from "../../../backend/serverless/memberCardQr";
import { savePicture, SITE } from "../lib/businessCardImage";
import { drawPost, savePhotos, type PostPicture } from "../lib/postImage";

const GREEN = "#1a4d2e";
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, padding: "0 15px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, font: "inherit", fontWeight: 700, fontSize: 15, textDecoration: "none", cursor: "pointer" };
export const shortLink = (code: string) => `${SITE}/p/${code}`;

/** Opens the phone's own share list. Without one, it copies the link. */
export async function shareLink(title: string, code: string): Promise<"shared" | "copied"> {
  const url = shortLink(code);
  if (navigator.share) { try { await navigator.share({ title, text: title, url }); return "shared"; } catch (e: any) { if (e?.name === "AbortError") return "shared"; } }
  await navigator.clipboard.writeText(`${title}\n${url}`); return "copied";
}
/** One small button for lists of posts. */
export function ShareButton({ title, code }: { title: string; code: string }) {
  const [done, setDone] = useState("");
  return <button type="button" style={{ ...btn, border: 0, padding: "0 8px", background: "transparent" }} aria-label={`Share ${title}`} onClick={() => shareLink(title, code).then((r) => { if (r === "copied") { setDone("Link copied"); setTimeout(() => setDone(""), 2500); } }).catch(() => setDone("Could not copy"))}>{done ? <Check size={17} aria-hidden /> : <Share2 size={17} aria-hidden />}<span role="status">{done || "Share"}</span></button>;
}
export function ShareBox({ picture, photos = [], compact }: { picture: PostPicture; photos?: string[]; compact?: boolean }) {
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false), url = shortLink(picture.code), message = encodeURIComponent(`${picture.title}\n${url}`);
  const path = useMemo(() => qrMatrix(url).flatMap((r, y) => r.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join(""), [url]);
  const run = async (job: () => Promise<unknown>, done = "") => { setBusy(true); setNote(""); try { await job(); setNote(done); } catch (e: any) { setNote(e?.message || "This did not work. Please try again."); } finally { setBusy(false); } };
  return <section aria-label="Share this" style={{ display: "flex", flexWrap: "wrap", gap: "16px 22px", alignItems: "center", marginTop: compact ? 14 : 38, padding: compact ? "14px 0 0" : 18, borderTop: compact ? "1px solid #dfe6e1" : undefined, background: compact ? undefined : "#f3f6f2", borderRadius: compact ? 0 : 12, fontSize: 15, color: "#33413a" }}>
    <svg role="img" aria-label={`Scan code ${codeText(picture.code)}`} viewBox="0 0 45 45" width={compact ? 92 : 128} height={compact ? 92 : 128} shapeRendering="crispEdges" style={{ background: "white", border: "1px solid #cfd9d2", borderRadius: 8, flex: "none" }}><rect width="45" height="45" fill="white" /><path d={path} fill="black" /></svg>
    <div style={{ flex: "1 1 250px", minWidth: 0 }}>
      {!compact && <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 21, margin: "0 0 4px" }}>Share this</h2>}
      <p style={{ margin: "0 0 12px", overflowWrap: "anywhere" }}>Code <strong style={{ letterSpacing: 1 }}>{codeText(picture.code)}</strong><br />{url.replace("https://", "")}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <a style={{ ...btn, background: "#15803d", borderColor: "#15803d", color: "white" }} href={`https://wa.me/?text=${message}`} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden />WhatsApp</a>
        <a style={{ ...btn, background: "#1d4ed8", borderColor: "#1d4ed8", color: "white" }} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer"><Facebook size={17} aria-hidden />Facebook</a>
        <a style={btn} href={`https://twitter.com/intent/tweet?text=${message}`} target="_blank" rel="noreferrer" aria-label="Share on X"><Twitter size={17} aria-hidden />X</a>
        <button type="button" style={btn} onClick={() => run(() => navigator.clipboard.writeText(url), "Link copied.")}><Copy size={17} aria-hidden />Copy link</button>
        <button type="button" style={btn} disabled={busy} onClick={() => run(async () => savePicture(await drawPost(document.createElement("canvas"), picture), `anjuman-${picture.code}.png`))}><ImageDown size={17} aria-hidden />Save picture</button>
        {/* More than 20 at once is too heavy for a phone; each photo has its own save button when it is open. */}
        {photos.length > 0 && photos.length <= 20 && <button type="button" style={btn} disabled={busy} onClick={() => run(() => savePhotos(photos, `anjuman-${picture.code}`))}><Download size={17} aria-hidden />{photos.length > 1 ? `Save ${photos.length} photos` : "Save photo"}</button>}
      </div><p role="status" style={{ margin: note ? "10px 0 0" : 0, fontWeight: 700, color: GREEN }}>{note}</p></div></section>;
}
