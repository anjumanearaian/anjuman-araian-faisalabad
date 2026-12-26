import { logosBelow } from "../../../backend/lib/sitePartList";
import { SponsorLogos } from "./SponsorLogos";
import { Outlet, useLocation } from "react-router";
import { useEffect } from "react";
import { Navbar } from "./Navbar";
import Footer from "./Footer";
import { WhatsAppButton } from "./WhatsAppButton";
import { AnnouncementPopup } from "./AnnouncementPopup";
import { PartGate } from "./PartGate";
import { fetchSiteSettings, getSiteSettings } from "../lib/settingsStore";
import { countVisit } from "../lib/visitCounter";
import { loadSiteContent, useContentReady, useFooterOffice, useSocialLinks } from "../lib/siteContentStore";
import { CONTENT_PAGES } from "../../../backend/lib/siteContent";
import publicPageSeo from "../lib/publicPageSeo.json";

const WRITTEN_PAGES = new Set(CONTENT_PAGES.map((page) => page.path).filter((path) => path.length > 1));
const DEFAULT_TITLE = "Anjuman-e-Araian Faisalabad | Official Community Platform";
const DEFAULT_DESCRIPTION = "Official platform of Anjuman-e-Araian Faisalabad for membership, community welfare, news, events, leadership, business directory and community services.";

function setMeta(selector: string, attr: "name" | "property", key: string, content: string) {
  let node = document.head.querySelector<HTMLMetaElement>(selector);
  if (!node) {
    node = document.createElement("meta");
    node.setAttribute(attr, key);
    document.head.appendChild(node);
  }
  node.content = content;
}

const SITE_ORIGIN = "https://anjumanearaian.org";
const PUBLIC_PAGE_SEO: Record<string, string[]> = publicPageSeo;

function applySeo(pathname: string) {
  pathname = pathname.replace(/\/+$/, "") || "/";
  // Update, business and coupon pages set their own post-specific metadata after loading.
  // Do not overwrite those tags with the site-wide defaults.
  if (/^\/(updates|offer|coupon|item)\/[^/]+/.test(pathname) || (/^\/business\/[^/]+/.test(pathname) && pathname !== "/business/submit")) return;

  const isBusinessDirectory = pathname === "/business";
  const isBusinessForm = pathname === "/business/submit";
  const isMatrimonialLanding = pathname === "/matrimonial";
  const isPrivateMatrimonial = pathname.startsWith("/matrimonial/");

  const title = PUBLIC_PAGE_SEO[pathname]?.[0] || (isBusinessForm ? "Register Your Business | Anjuman-e-Araian Faisalabad" : isPrivateMatrimonial ? "Secure Matrimonial Portal | Anjuman-e-Araian Faisalabad" : DEFAULT_TITLE);
  const description = PUBLIC_PAGE_SEO[pathname]?.[1] || DEFAULT_DESCRIPTION;

  const publicPage = Boolean(PUBLIC_PAGE_SEO[pathname]) || isBusinessDirectory || isMatrimonialLanding;
  const robots = publicPage ? "index, follow" : "noindex, nofollow, noarchive, nosnippet";
  const canonicalUrl = `${SITE_ORIGIN}${pathname}`;

  document.title = title;
  setMeta('meta[name="description"]', "name", "description", description);
  setMeta('meta[name="robots"]', "name", "robots", robots);
  setMeta('meta[name="googlebot"]', "name", "googlebot", robots);
  setMeta('meta[property="og:title"]', "property", "og:title", title);
  setMeta('meta[property="og:description"]', "property", "og:description", description);
  setMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl);
  setMeta('meta[property="og:type"]', "property", "og:type", "website");
  setMeta('meta[name="twitter:title"]', "name", "twitter:title", title);
  setMeta('meta[name="twitter:description"]', "name", "twitter:description", description);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  if (publicPage) canonical.href = canonicalUrl;
  else canonical.remove();

  // Link-preview thumbnail: always the Anjuman share image (rishta pages use the rishta image).
  const shareImage = SITE_ORIGIN + (pathname.startsWith("/rishta") || pathname.startsWith("/matrimonial") ? "/og/rishta-share.png" : "/og/anjuman-share.png");
  setMeta('meta[property="og:image"]', "property", "og:image", shareImage);
  setMeta('meta[property="og:image:secure_url"]', "property", "og:image:secure_url", shareImage);
  setMeta('meta[name="twitter:image"]', "name", "twitter:image", shareImage);
  document.getElementById("araian-route-jsonld")?.remove();
  if (pathname === "/") {
    const script = document.createElement("script");
    script.id = "araian-route-jsonld";
    script.type = "application/ld+json";
    script.text = JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE_ORIGIN}/#website`, name: "Anjuman-e-Araian Faisalabad", url: `${SITE_ORIGIN}/`, inLanguage: ["en", "ur"], publisher: { "@id": `${SITE_ORIGIN}/#organization` } });
    document.head.appendChild(script);
  } else if (isBusinessDirectory || isMatrimonialLanding) {
    const script = document.createElement("script");
    script.id = "araian-route-jsonld";
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Service",
      name: isBusinessDirectory ? "Anjuman-e-Araian Faisalabad Business Directory" : "Anjuman-e-Araian Faisalabad Private Matrimonial Matching Service",
      description,
      url: canonicalUrl,
      provider: { "@type": "Organization", name: "Anjuman-e-Araian Faisalabad", url: SITE_ORIGIN },
      areaServed: isMatrimonialLanding ? ["Pakistan", "Worldwide"] : "Pakistan",
    });
    document.head.appendChild(script);
  }
}

export function Layout() {
  const { pathname, hash } = useLocation();
  const contentReady = useContentReady();
  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo(pathname);
    countVisit(pathname);
  }, [pathname]);
  // One description of the organisation for search engines, with the address and social pages saved in Admin.
  const social = useSocialLinks().map((link) => link.url).join("\n"), address = useFooterOffice()?.address || "";
  useEffect(() => {
    const node = document.getElementById("araian-org-jsonld");
    if (!node) return;
    const settings = getSiteSettings();
    try {
      const org = JSON.parse(node.textContent || "{}");
      node.textContent = JSON.stringify({ ...org, logo: `${SITE_ORIGIN}/icons/app-512.png`, ...(settings.contactEmail ? { email: settings.contactEmail } : {}), ...(settings.contactPhone ? { telephone: settings.contactPhone } : {}), address: { ...org.address, ...(address ? { streetAddress: address } : {}) }, ...(social ? { sameAs: social.split("\n") } : {}) });
    } catch { /* The first description stays. */ }
  }, [social, address]);
  // Links such as /contact#offices open at that part once the page is on screen.
  useEffect(() => {
    if (!hash || !contentReady) return;
    const timer = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }), 120);
    return () => window.clearTimeout(timer);
  }, [pathname, hash, contentReady]);

  useEffect(() => {
    fetchSiteSettings().catch(console.error);
    void loadSiteContent();
  }, []);

  return (
    <div style={{ fontFamily: "'Lato', sans-serif", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Navbar />
      <main style={{ flex: 1, visibility: contentReady || !WRITTEN_PAGES.has(pathname.replace(/\/+$/, "")) ? "visible" : "hidden" }}><PartGate><Outlet /></PartGate>{logosBelow(pathname) && <SponsorLogos key={pathname} page={logosBelow(pathname)!} below />}</main>
      <Footer />
      <WhatsAppButton />
      {pathname === "/" && <AnnouncementPopup />}{/* only on the home page: a shared link or a form must open straight away */}
    </div>
  );
}
