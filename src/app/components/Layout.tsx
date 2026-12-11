import { Outlet, useLocation } from "react-router";
import { useEffect } from "react";
import { Navbar } from "./Navbar";
import Footer from "./Footer";
import { WhatsAppButton } from "./WhatsAppButton";
import { fetchSiteSettings } from "../lib/settingsStore";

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
const PUBLIC_PAGE_SEO: Record<string, [string, string]> = {
  "/": [
    "Anjuman-e-Araian Faisalabad | Official Community Platform",
    "Official website of Anjuman-e-Araian Faisalabad, covering membership, community welfare, leadership, events and public services."
  ],
  "/about": [
    "About Anjuman-e-Araian Faisalabad",
    "Learn about Anjuman-e-Araian Faisalabad, its objectives and community services."
  ],
  "/history": [
    "History of Anjuman-e-Araian Faisalabad",
    "Explore the history and development of Anjuman-e-Araian Faisalabad."
  ],
  "/vision-mission": [
    "Vision and Mission | Anjuman-e-Araian Faisalabad",
    "Read the vision, mission and community welfare objectives of Anjuman-e-Araian Faisalabad."
  ],
  "/constitution": [
    "Constitution | Anjuman-e-Araian Faisalabad",
    "Read the constitution and organizational framework of Anjuman-e-Araian Faisalabad."
  ],
  "/leadership-messages": [
    "Leadership Messages | Anjuman-e-Araian Faisalabad",
    "Read official messages from the leadership of Anjuman-e-Araian Faisalabad."
  ],
  "/founders": [
    "Founders | Anjuman-e-Araian Faisalabad",
    "Learn about the founders of Anjuman-e-Araian Faisalabad."
  ],
  "/ex-presidents": [
    "Former Presidents | Anjuman-e-Araian Faisalabad",
    "Explore the former presidents of Anjuman-e-Araian Faisalabad."
  ],
  "/members": [
    "Member Directory | Anjuman-e-Araian Faisalabad",
    "Explore the public member directory of Anjuman-e-Araian Faisalabad. Private contact information remains protected."
  ],
  "/cabinet": [
    "Cabinet | Anjuman-e-Araian Faisalabad",
    "View the cabinet of Anjuman-e-Araian Faisalabad."
  ],
  "/advisory-board": [
    "Advisory Board | Anjuman-e-Araian Faisalabad",
    "Learn about the advisory board of Anjuman-e-Araian Faisalabad."
  ],
  "/updates": [
    "News and Events | Anjuman-e-Araian Faisalabad",
    "Read official community news, announcements, reports and event updates from Anjuman-e-Araian Faisalabad."
  ],
  "/media": [
    "Media Gallery | Anjuman-e-Araian Faisalabad",
    "Explore published photographs and media from community events and activities."
  ],
  "/overseas": [
    "Overseas Community | Anjuman-e-Araian Faisalabad",
    "Learn about the overseas community and its connections with Anjuman-e-Araian Faisalabad."
  ],
  "/contact": [
    "Contact | Anjuman-e-Araian Faisalabad",
    "Find official contact information for Anjuman-e-Araian Faisalabad."
  ],
  "/privacy-policy": [
    "Privacy Policy | Anjuman-e-Araian Faisalabad",
    "Read the website privacy policy and information about personal data protection."
  ],
  "/terms": [
    "Terms of Use | Anjuman-e-Araian Faisalabad",
    "Read the terms of use for the Anjuman-e-Araian Faisalabad website."
  ],
  "/cookie-policy": [
    "Cookie Policy | Anjuman-e-Araian Faisalabad",
    "Read the website cookie policy."
  ],
  "/payment-refund-policy": [
    "Payment and Refund Policy | Anjuman-e-Araian Faisalabad",
    "Read the published policy on payments and refunds."
  ],
  "/disclaimer": [
    "Disclaimer | Anjuman-e-Araian Faisalabad",
    "Read the official website disclaimer."
  ]
};

function applySeo(pathname: string) {
  pathname = pathname.replace(/\/+$/, "") || "/";
  // Update detail pages set their own post-specific metadata after loading.
  // Do not overwrite those tags with the site-wide defaults.
  if (/^\/updates\/[^/]+/.test(pathname)) return;

  const isBusinessDirectory = pathname === "/business";
  const isBusinessForm = pathname === "/business/submit";
  const isMatrimonialLanding = pathname === "/matrimonial";
  const isPrivateMatrimonial = pathname.startsWith("/matrimonial/");

  const title = isBusinessDirectory
    ? "Araian Business Directory Faisalabad | Anjuman-e-Araian"
    : isBusinessForm
      ? "Register Your Business | Anjuman-e-Araian Faisalabad"
      : isMatrimonialLanding
        ? "Private Matrimonial Matching Service | Anjuman-e-Araian Faisalabad"
        : isPrivateMatrimonial
          ? "Secure Matrimonial Portal | Anjuman-e-Araian Faisalabad"
          : PUBLIC_PAGE_SEO[pathname]?.[0] || DEFAULT_TITLE;

  const description = isBusinessDirectory
    ? "Explore verified Araian-owned and community businesses in Faisalabad and beyond. Search by business name, category and city through the official Anjuman-e-Araian Faisalabad directory."
    : isBusinessForm
      ? "Submit a business profile for review and inclusion in the official Anjuman-e-Araian Faisalabad Business Directory."
      : isMatrimonialLanding
        ? "Privacy-controlled matrimonial matching for Pakistan-based and overseas applicants, with verified profiles, structured preferences, consent-based introductions and protected personal details."
        : isPrivateMatrimonial
          ? "Private matrimonial profile, matching and consent portal. Personal candidate information is not intended for public search indexing."
          : PUBLIC_PAGE_SEO[pathname]?.[1] || DEFAULT_DESCRIPTION;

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

  for (const selector of ['meta[property="og:image"]', 'meta[property="og:image:width"]', 'meta[property="og:image:height"]', 'meta[property="og:image:secure_url"]', 'meta[property="og:image:alt"]', 'meta[name="twitter:image"]']) document.head.querySelector(selector)?.remove();
  document.getElementById("araian-route-jsonld")?.remove();
  if (pathname === "/") {
    const script = document.createElement("script");
    script.id = "araian-route-jsonld";
    script.type = "application/ld+json";
    script.text = JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: "Anjuman-e-Araian Faisalabad", url: SITE_ORIGIN });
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
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo(pathname);
  }, [pathname]);

  useEffect(() => {
    fetchSiteSettings().catch(console.error);
  }, []);

  return (
    <div style={{ fontFamily: "'Lato', sans-serif", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Navbar />
      <main style={{ flex: 1 }}><Outlet /></main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
