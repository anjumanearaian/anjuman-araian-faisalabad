// GOV-03/14: recognise YouTube / Vimeo / direct video links without loading anything from them.
export type VideoSource = { kind: "youtube"; id: string } | { kind: "vimeo"; id: string } | { kind: "file"; url: string } | { kind: "link"; url: string };

export function parseVideo(url: string): VideoSource | null {
  const raw = String(url || "").trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id = "";
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
      id = u.searchParams.get("v") || "";
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      if (!id && m) id = m[1];
    }
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) return { kind: "youtube", id };
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const v = u.pathname.split("/").filter(Boolean).pop() || "";
      if (/^\d{5,12}$/.test(v)) return { kind: "vimeo", id: v };
    }
    if (u.protocol === "https:" || u.protocol === "http:") return /\.(mp4|webm|ogg)(\?|$)/i.test(u.pathname) ? { kind: "file", url: raw } : { kind: "link", url: raw };
  } catch {
    if (/^\/(api\/files|uploads)\//.test(raw)) return { kind: "file", url: raw };
  }
  return null;
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
export const youtubeWatch = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
// Privacy-enhanced player; only requested after the visitor presses Play.
export const youtubePlayer = (id: string) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
export const vimeoPlayer = (id: string) => `https://player.vimeo.com/video/${encodeURIComponent(id)}?autoplay=1&dnt=1`;
