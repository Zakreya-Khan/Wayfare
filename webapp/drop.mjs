import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
const site = process.argv[2];
mkdirSync(site, { recursive: true });
const allowed = [
  "index.html",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "icon.svg",
  "maskable.png",
  "sw.js",
];
if (readdirSync(site).some((n) => !allowed.includes(n)))
  throw Error("Use a clean destination");
let html = readFileSync("dist/index.html", "utf8");
if (
  html.includes('<script type="application/octet-stream" id="wayfare-archive"')
)
  throw Error("Use the public planner shell.");
const extra =
  '<meta name="wayfare-drop" content="1"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Wayfare"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="referrer" content="no-referrer"><link rel="apple-touch-icon" href="/icon-192.png"><link rel="icon" href="/icon-192.png"><link rel="manifest" href="/manifest.webmanifest">';
html = html.replace("<head>", "<head>" + extra);
writeFileSync(join(site, "index.html"), html);
const manifest = JSON.parse(readFileSync("public/manifest.webmanifest"));
manifest.name = "Wayfare";
manifest.short_name = "Wayfare";
manifest.description = "Your offline planner with manual AirDrop transfers";
writeFileSync(join(site, "manifest.webmanifest"), JSON.stringify(manifest));
for (const name of ["icon-192.png", "icon-512.png", "icon.svg", "maskable.png"])
  cpSync(join("public", name), join(site, name));
const sw = readFileSync("webapp/drop-sw.js", "utf8");
const release = createHash("sha256")
  .update(html)
  .update(sw)
  .update(JSON.stringify(manifest))
  .digest("hex")
  .slice(0, 20);
writeFileSync(join(site, "sw.js"), sw.replace("__VERSION__", release));
console.log("AirDrop edition", release);
