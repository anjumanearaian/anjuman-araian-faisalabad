// GOV-03/14: lightweight video — shows only a thumbnail until Play is pressed, so pages stay fast and
// YouTube / Vimeo carry the streaming load. Always offers "Watch on YouTube" as a fallback.
import { useState } from "react";
import { parseVideo, vimeoPlayer, youtubePlayer, youtubeThumb, youtubeWatch } from "../lib/videoLinks";

const GREEN = "#1a4d2e";

export function VideoEmbed({ url, title }: { url: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const v = parseVideo(url);
  if (!v) return null;
  const box: React.CSSProperties = { position: "relative", paddingTop: "56.25%", borderRadius: 12, overflow: "hidden", background: "#111" };
  if (v.kind === "file") return <video src={v.url} controls preload="none" style={{ width: "100%", maxHeight: 560, borderRadius: 12, background: "#111" }} aria-label={title} />;
  if (v.kind === "link") return <a href={v.url} target="_blank" rel="noopener noreferrer" style={{ color: GREEN, fontWeight: 700 }}>Open video: {title}</a>;
  if (playing) return <div style={box}>
    <iframe src={v.kind === "youtube" ? youtubePlayer(v.id) : vimeoPlayer(v.id)} title={title} loading="lazy"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
  </div>;
  return <div>
    <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`} style={{ ...box, display: "block", width: "100%", border: 0, padding: 0, cursor: "pointer" }}>
      {v.kind === "youtube" && <img src={youtubeThumb(v.id)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
      <span aria-hidden style={{ position: "absolute", inset: 0, background: "linear-gradient(transparent 55%, rgba(0,0,0,.55))" }} />
      <span aria-hidden style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 72, height: 50, borderRadius: 14, background: "#e62117", display: "grid", placeItems: "center" }}>
        <span style={{ width: 0, height: 0, borderTop: "11px solid transparent", borderBottom: "11px solid transparent", borderLeft: "18px solid white", marginLeft: 4 }} />
      </span>
      <span style={{ position: "absolute", left: 14, right: 14, bottom: 12, color: "white", fontWeight: 700, fontSize: 16, textAlign: "left", textShadow: "0 1px 3px rgba(0,0,0,.6)" }}>{title}</span>
    </button>
    {v.kind === "youtube" && <a href={youtubeWatch(v.id)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 8, color: GREEN, fontWeight: 700, fontSize: 14 }}>Watch on YouTube ↗</a>}
  </div>;
}
