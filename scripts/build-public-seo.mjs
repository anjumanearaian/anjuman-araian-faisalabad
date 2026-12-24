import fs from "node:fs";
import path from "node:path";
const origin = "https://anjumanearaian.org";
const pages = JSON.parse(fs.readFileSync("src/app/lib/publicPageSeo.json", "utf8"));
const shell = fs.readFileSync("dist/index.html", "utf8");
const escape = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const setMeta = (html, attr, name, value) => {
  const expression = new RegExp('<meta\\s+' + attr + '="' + name + '"[^>]*>', "i");
  const tag = '<meta ' + attr + '="' + name + '" content="' + escape(value) + '" />';
  return expression.test(html) ? html.replace(expression, () => tag) : html.replace("</head>", () => tag + "\n</head>");
};
fs.mkdirSync("dist/seo-pages", {recursive:true});
// Until the page's own code has loaded, and for search and AI crawlers that do not run it, every public page shows its
// name, what it is about and links to the other pages. React replaces this block when it starts.
const heading = title => title.split("|")[0].trim();
const links = Object.entries(pages).map(([to,[name]]) => '<a style="color:#1a4d2e;padding:6px 0" href="' + escape(to) + '">' + escape(to === "/" ? "Home" : heading(name)) + "</a>").join("");
const firstView = (title,description) => '<div id="root"><main style="max-width:900px;margin:0 auto;padding:48px 24px;font-family:Lato,Arial,sans-serif;color:#26332b;line-height:1.7"><p style="margin:0;color:#6d5417;font-weight:700">Anjuman-e-Araian Faisalabad</p><h1 style="color:#1a4d2e;font-size:30px;line-height:1.25;margin:6px 0 12px">' + escape(heading(title)) + "</h1><p>" + escape(description) + '</p><nav aria-label="All pages" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:2px 18px;margin-top:22px">' + links + "</nav></main></div>";
for (const [route,[title,description]] of Object.entries(pages)) {
  const canonical = origin + route;
  let html = shell.replace(/<title>[\s\S]*?<\/title>/i, () => "<title>" + escape(title) + "</title>");
  html = setMeta(html,"name","description",description);
  html = setMeta(html,"property","og:title",title);
  html = setMeta(html,"property","og:description",description);
  html = setMeta(html,"property","og:url",canonical);
  html = setMeta(html,"name","twitter:title",title);
  html = setMeta(html,"name","twitter:description",description);
  html = html.replace(/<link\s+rel="canonical"[^>]*>/gi,"");
  html = html.replace("</head>", () => '<link rel="canonical" href="' + escape(canonical) + '" />\n</head>');
  html = html.replace('<div id="root"></div>', () => firstView(title,description));
  const dest = route === "/" ? "dist/index.html" : path.join("dist/seo-pages",route.slice(1)+".html");
  fs.writeFileSync(dest,html);
}
console.log("Generated initial HTML metadata for " + Object.keys(pages).length + " public routes.");
