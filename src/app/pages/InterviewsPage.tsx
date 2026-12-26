// GOV-03/07: interviews with community personalities. Videos stay on YouTube; nothing loads from it until Play is pressed.
import { useEffect } from "react";
import { PageHeader } from "../components/PageHeader";
import { useLocation } from "react-router";
import { ShareBox } from "../components/ShareBox";
import { interviewCode } from "../../../backend/lib/shortCodes";
import { SponsorLogos } from "../components/SponsorLogos";
import { VideoEmbed } from "../components/VideoEmbed";
import { useInterviews, usePageText, useSocialLinks } from "../lib/siteContentStore";
import { paragraphs, youtubeId } from "../../../backend/lib/siteContent";
import { youtubeThumb } from "../lib/videoLinks";

const GREEN = "#1a4d2e";
const day = (date: string) => (date ? new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

export function InterviewsPage() {
  const t = usePageText("interviews-page"), list = useInterviews(), channel = useSocialLinks().find((link) => link.site === "YouTube");
  const data = JSON.stringify(list);
  useEffect(() => {
    const videos = JSON.parse(data) as typeof list;
    if (!videos.length) return;
    const script = document.createElement("script");
    script.type = "application/ld+json"; script.id = "interviews-jsonld";
    script.text = JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", itemListElement: videos.map((v, i) => ({ "@type": "ListItem", position: i + 1, item: {
      "@type": "VideoObject", name: v.title || `Interview with ${v.name}`, description: v.summary || `Interview with ${v.name}${v.post ? `, ${v.post}` : ""}, by Anjuman-e-Araian Faisalabad.`,
      thumbnailUrl: youtubeThumb(youtubeId(v.url)), embedUrl: `https://www.youtube.com/embed/${youtubeId(v.url)}`, ...(v.date ? { uploadDate: v.date } : {}), about: { "@type": "Person", name: v.name } } })) });
    document.head.appendChild(script);
    return () => script.remove();
  }, [data]);
  // A shared code opens this page at the right interview.
  const watch = new URLSearchParams(useLocation().search).get("watch");
  useEffect(() => { if (watch && list.some((v) => v.id === watch)) document.getElementById(watch)?.scrollIntoView(); }, [watch, data]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div>
    <PageHeader title={t.title} subtitle={t.subtitle} breadcrumb={["Home", "Interviews"]} />
    <section style={{ maxWidth: 1140, margin: "0 auto", padding: "44px 20px 64px" }}>
      <div style={{ maxWidth: 720, marginBottom: 28 }}>{paragraphs(t.intro).map((p, i) => <p key={i} dir="auto" style={{ color: "#444", fontSize: 16, lineHeight: 1.8, margin: "0 0 12px" }}>{p}</p>)}
        {channel && <a href={channel.url} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, color: GREEN, fontWeight: 700 }}>Open our YouTube channel</a>}</div>
      {!list.length && <p dir="auto" style={{ background: "#f8f5ef", borderRadius: 10, padding: 20, color: "#444", fontSize: 16 }}>{t.empty_text}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,330px),1fr))", gap: 26 }}>
        {list.map((v) => <article key={v.id} id={v.id} dir="auto" style={{ minWidth: 0, scrollMarginTop: 110 }}>
          <VideoEmbed url={v.url} title={v.title || `Interview with ${v.name}`} />
          <h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 21, fontWeight: 700, margin: "14px 0 2px" }}>{v.name}</h2>
          <p style={{ color: "#6d5417", fontWeight: 700, fontSize: 14, margin: 0 }}>{[v.post, day(v.date)].filter(Boolean).join(" · ")}</p>
          {v.title && <p style={{ color: "#333", fontWeight: 700, fontSize: 16, margin: "8px 0 0" }}>{v.title}</p>}
          {v.summary && <p style={{ color: "#444", fontSize: 15, lineHeight: 1.7, margin: "6px 0 0", whiteSpace: "pre-line" }}>{v.summary}</p>}
          <ShareBox compact picture={{ title: v.title || `Interview with ${v.name}`, label: "Interview", date: day(v.date), place: [v.name, v.post].filter(Boolean).join(", "), image: youtubeThumb(youtubeId(v.url)), code: interviewCode(v.id), action: "Scan to watch the interview" }} />
        </article>)}
      </div>
      <SponsorLogos page="logos_interviews" />
    </section>
  </div>;
}
