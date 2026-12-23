import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { qrMatrix, saveRishtaCard } from "../../lib/rishtaCardImage";
import type { BasicCard } from "../../lib/rishtaShare";
// Every profile has its own number and code. Scanning opens that profile's card, where interest can be sent.
export function ProfileQr({ url, code, size = 150 }: { url: string; code: string; size?: number }) {
  const d = useMemo(() => qrMatrix(url).flatMap((r, y) => r.flatMap((on, x) => on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join(""), [url]);
  return <svg role="img" aria-label={`QR code for ${code}`} viewBox="0 0 45 45" width={size} height={size} shapeRendering="crispEdges" style={{ background: "white", borderRadius: 8, border: "1px solid #c9d8ce", flexShrink: 0 }}><rect width="45" height="45" fill="white"/><path d={d} fill="black"/></svg>;
}
export function SaveCardButton({ card, style }: { card: BasicCard; style: React.CSSProperties }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <><button type="button" disabled={busy} style={style} onClick={() => { setBusy(true); setError(""); saveRishtaCard(card).catch(e => setError(e?.message || "The card could not be made.")).finally(() => setBusy(false)); }}><Download size={18} style={{ marginInlineEnd: 6 }}/>{busy ? "…" : "Card with QR · کارڈ"}</button>{error && <span role="alert" style={{ color: "#8f1d12", fontSize: 15 }}>{error}</span>}</>;
}
