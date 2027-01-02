// The site on this computer, served like GitHub Pages serves it: /team opens team.html, a folder opens its
// index.html, and a missing page gets 404.html.
//
//   node scripts/serve.mjs          → http://localhost:8765/
//   node scripts/serve.mjs 8800     → another port
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2]) || 8765;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf", ".woff2": "font/woff2" };
const isFile = (f) => { try { return statSync(f).isFile(); } catch (e) { return false; } };
const isDir = (f) => { try { return statSync(f).isDirectory(); } catch (e) { return false; } };

createServer((req, res) => {
  let path;
  try { path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); } catch (e) { res.writeHead(400); return res.end(); }
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || path.split("/").some((s) => s.startsWith(".") && s !== "." && s !== "..")) { res.writeHead(404); return res.end(); }
  // a folder without its closing slash: add it, so the page's relative links work
  if (isDir(file) && !path.endsWith("/")) { res.writeHead(301, { location: path + "/" + (new URL(req.url, "http://x").search) }); return res.end(); }
  const found = [file, join(file, "index.html"), file + ".html"].find(isFile);
  const out = found || join(ROOT, "404.html");
  res.writeHead(found ? 200 : 404, { "content-type": TYPES[extname(out)] || "application/octet-stream", "cache-control": "no-cache" });
  res.end(readFileSync(out));
}).listen(PORT, "127.0.0.1", () => console.log(`SANAD site: http://localhost:${PORT}/`)); // this computer only
