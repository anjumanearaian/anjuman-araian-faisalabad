// GOV-03/14: latest event videos on the homepage, from the single Media library. Thumbnails only
// until a visitor presses Play; the section hides itself when there are no videos.
import { usePageText } from "../../lib/siteContentStore";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { fetchMediaAlbums, type MediaAlbum } from "../../lib/mediaStore";
import { parseVideo } from "../../lib/videoLinks";
import { VideoEmbed } from "../VideoEmbed";

export default function VideosSection() {
  const t = usePageText("home");
  const [items, setItems] = useState<Array<{ url: string; title: string; key: string }>>([]);
  useEffect(() => {
    let live = true;
    fetchMediaAlbums().then((albums: MediaAlbum[]) => {
      if (!live) return;
      const vids = albums.flatMap((a) => a.videos.map((v) => ({ url: v.url, title: a.title, key: a.key + v.id })))
        .filter((v) => { const p = parseVideo(v.url); return p && (p.kind === "youtube" || p.kind === "vimeo"); }).slice(0, 3);
      setItems(vids);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!items.length) return null;
  return <section aria-labelledby="home-videos" style={{ padding: "56px 6vw", background: "#faf8f3" }}>
    <div style={{ maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <h2 id="home-videos" style={{ margin: 0, color: "#1a4d2e", fontFamily: "'Playfair Display', serif", fontSize: 30 }}>{t.videos_heading}</h2>
        <Link to="/media" style={{ color: "#1a4d2e", fontWeight: 700 }}>All photos & videos →</Link>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 20 }}>
        {items.map((v) => <VideoEmbed key={v.key} url={v.url} title={v.title} />)}
      </div>
    </div>
  </section>;
}
