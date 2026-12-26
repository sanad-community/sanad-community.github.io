// Saves each content page with its text already in the HTML, so search engines (and link previews, and visitors
// before the scripts run) see the whole page and not an empty frame. The browser's scripts then draw the page again as
// before (in the visitor's language, with fresh meetups), so nothing changes for visitors.
//
//   node scripts/prerender.mjs        (run before publishing; needs Google Chrome)
//
// It also writes one page per program (program-<id>.html, from program.html, with its own title and description)
// and the sitemap. A program added later without running this still opens: 404.html sends program-<id>.html to
// program.html?p=<id>.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://sanad-community.org";
const CHROME = process.env.CHROME || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const PAGES = ["index.html", "programs.html", "team.html", "privacy.html"];
const SITEMAP_EXTRA = ["join.html", "volunteer.html", "speakers.html", "members.html"]; // in the sitemap, drawn in the browser only (forms, the directory)
const read = (f) => readFileSync(join(ROOT, f), "utf8");
// a page's public address: without «.html» (GitHub Pages serves team.html at /team)
const address = (f) => `${SITE}/${f === "index.html" ? "" : f.replace(/\.html$/, "")}`;
const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---- the program pages: program.html with the program's own title, description and address
const programs = JSON.parse(read("data/programs.json")).programs;
const template = read("program.html");
const summary = (p) => {
  const text = String((p.intro || p.text || {}).ar || "").split(/\n\s*\n/)[0].replace(/\s+/g, " ").trim();
  return text.length > 160 ? text.slice(0, 157).replace(/\s+\S*$/, "") + "…" : text;
};
const setMeta = (html, re, value) => {
  if (!re.test(html)) throw new Error("program.html: missing " + re);
  return html.replace(re, (m, a, b) => a + attr(value) + b);
};
const withCanonical = (html, url) => {
  const tag = `<link rel="canonical" href="${attr(url)}">`;
  if (/<link rel="canonical"[^>]*>/.test(html)) return html.replace(/<link rel="canonical"[^>]*>/, tag);
  return html.replace(/(\n\s*<meta property="og:url"[^>]*>)/, `$1\n  ${tag}`);
};
for (const p of programs) {
  if (!/^[A-Za-z0-9_-]+$/.test(p.id)) throw new Error("program id: " + p.id);
  const name = p.name.ar, desc = summary(p) || `${name} — مبادرة من مجتمع سند للباحثات والباحثين العرب.`;
  const url = `${SITE}/program-${p.id}`;
  let html = template.replace(/<body[^>]*>/, `<body data-program="${attr(p.id)}">`);
  html = setMeta(html, /(<title>)[^<]*(<\/title>)/, `${name} | SANAD`);
  html = setMeta(html, /(<meta name="description" content=")[^"]*(">)/, desc);
  html = setMeta(html, /(<meta property="og:title" content=")[^"]*(">)/, `${name} | سند`);
  html = setMeta(html, /(<meta property="og:description" content=")[^"]*(">)/, desc);
  html = setMeta(html, /(<meta property="og:url" content=")[^"]*(">)/, url);
  writeFileSync(join(ROOT, `program-${p.id}.html`), withCanonical(html, url));
}
const ids = new Set(programs.map((p) => p.id));
for (const f of readdirSync(ROOT)) {
  const m = f.match(/^program-([A-Za-z0-9_-]+)\.html$/);
  if (m && !ids.has(m[1])) { unlinkSync(join(ROOT, f)); console.log("removed", f); }
}
// the main pages point to their own address too
for (const f of PAGES) {
  const html = read(f), url = address(f);
  if (!/<meta property="og:url"/.test(html)) throw new Error(f + ": missing og:url");
  writeFileSync(join(ROOT, f), withCanonical(html, url));
}

// ---- a small local server for the site (only this folder; data files are read as on the site)
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "index.html";
  let file = join(ROOT, path);
  if (!existsSync(file) && existsSync(file + ".html")) file += ".html"; // /team → team.html, as on GitHub Pages
  if (!file.startsWith(ROOT + "/") || path.split("/").some((s) => s.startsWith(".")) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file)); }
  catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/`;

// ---- draw each page in Chrome and keep what the scripts wrote (the visit counter and web fonts are not loaded)
const profile = mkdtempSync(join(tmpdir(), "sanad-prerender-"));
const render = (url) => new Promise((ok, fail) => execFile(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run",
  `--user-data-dir=${profile}`, "--virtual-time-budget=8000", "--window-size=1280,900", ...(process.platform === "linux" ? ["--no-sandbox"] : []),
  "--host-resolver-rules=MAP gc.zgo.at 0.0.0.0, MAP *.goatcounter.com 0.0.0.0, MAP fonts.googleapis.com 0.0.0.0, MAP fonts.gstatic.com 0.0.0.0",
  "--dump-dom", url], { maxBuffer: 64 << 20, timeout: 60000 }, (err, out) => (err ? fail(err) : ok(out))));

// <div id="…">…</div> → <div id="…"></div> (its own closing tag, past any divs inside it)
function emptyElement(html, id) {
  const start = html.indexOf(`<div id="${id}"`);
  if (start < 0) return html;
  const inner = html.indexOf(">", start) + 1;
  const tags = /<(\/?)div\b[^>]*>/g;
  tags.lastIndex = inner;
  for (let depth = 1, m; (m = tags.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(0, inner) + html.slice(m.index);
  }
  return html;
}
const SCRIPTS = /\n?\s*<script src="content\.js"><\/script>/;
let failed = 0;
try {
  for (const f of [...PAGES, ...programs.map((p) => `program-${p.id}.html`)]) {
    const src = read(f), dom = await render(base + f + "?prerender"); // (app.js: no random order, see PRERENDER there)
    const open = src.match(/<body[^>]*>/), domOpen = dom.match(/<body[^>]*>/);
    const cut = dom.search(SCRIPTS), srcCut = src.search(SCRIPTS);
    if (!open || !domOpen || cut < 0 || srcCut < 0) { console.error("✗", f, "(page parts not found)"); failed++; continue; }
    let body = dom.slice(domOpen.index + domOpen[0].length, cut);
    // the world map is drawn by the script from a large file; the page keeps only its frame
    body = emptyElement(body, "worldMap");
    // links the scripts made from the page's own address: the site's address, not the local one used here
    body = body.split(base).join(`${SITE}/`).split(encodeURIComponent(base)).join(encodeURIComponent(`${SITE}/`));
    if (body.includes("127.0.0.1") || body.includes("?prerender") || body.includes("&prerender")) { console.error("✗", f, "(a local address is left in the page)"); failed++; continue; }
    const text = body.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (/Content could not be loaded/.test(body) || text.length < 400) { console.error("✗", f, "(the page did not draw:", text.length, "characters)"); failed++; continue; }
    writeFileSync(join(ROOT, f), src.slice(0, open.index + open[0].length) + body + src.slice(srcCut));
    console.log("✓", f, text.length, "characters of text");
  }
} finally {
  server.close();
  rmSync(profile, { recursive: true, force: true });
}

// ---- the sitemap: the main pages and every program page
const today = new Date().toISOString().slice(0, 10);
const urls = [...PAGES, ...SITEMAP_EXTRA, ...programs.map((p) => `program-${p.id}.html`)]
  .map((f) => `  <url><loc>${address(f)}</loc><lastmod>${today}</lastmod></url>`);
writeFileSync(join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
console.log("sitemap.xml:", urls.length, "pages");
if (failed) { console.error(failed, "page(s) not saved"); process.exit(1); }
