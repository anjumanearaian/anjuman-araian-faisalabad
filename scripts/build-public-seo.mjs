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
  const dest = route === "/" ? "dist/index.html" : path.join("dist/seo-pages",route.slice(1)+".html");
  fs.writeFileSync(dest,html);
}
console.log("Generated initial HTML metadata for " + Object.keys(pages).length + " public routes.");
