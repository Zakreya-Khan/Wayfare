import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
process.umask(0o077);
const root =
  process.argv[2] ||
  join(homedir(), "Library/Application Support/Wayfare Mobile");
const site = join(root, "site");
mkdirSync(site, { recursive: true, mode: 0o700 });
const config = JSON.parse(readFileSync(join(root, "settings.json")));
let html = readFileSync("dist/index.html", "utf8");
if (
  html.includes('<script type="application/octet-stream" id="wayfare-archive"')
)
  throw Error("Use the public planner shell.");
const extra =
  '<meta name="wayfare-pwa" content="1"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Wayfare"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="referrer" content="no-referrer"><link rel="apple-touch-icon" href="/icon-192.png"><link rel="icon" href="/icon-192.png"><link rel="manifest" href="/manifest.webmanifest">';
html = html.replace("<head>", "<head>" + extra);
writeFileSync(join(site, "index.html"), html);
const manifest = JSON.parse(readFileSync("public/manifest.webmanifest"));
manifest.name = "Wayfare";
manifest.short_name = "Wayfare";
manifest.description = "Your offline planner with private Mac sync";
writeFileSync(join(site, "manifest.webmanifest"), JSON.stringify(manifest));
for (const name of ["icon-192.png", "icon-512.png", "icon.svg", "maskable.png"])
  cpSync(join("public", name), join(site, name));
const sw = readFileSync("webapp/sw.js", "utf8");
const release = createHash("sha256")
  .update(html)
  .update(sw)
  .update(JSON.stringify(manifest))
  .digest("hex")
  .slice(0, 20);
writeFileSync(join(site, "sw.js"), sw.replace("__VERSION__", release));
cpSync("webapp/server.mjs", join(root, "server.mjs"));
await build({
  entryPoints: ["src/validation.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: join(root, "validate.mjs"),
});
const stable = "/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk";
const sdk = existsSync(stable)
  ? stable
  : execFileSync("xcrun", ["--show-sdk-path"], { encoding: "utf8" }).trim();
execFileSync(
  "/usr/bin/swiftc",
  [
    "-sdk",
    sdk,
    "-target",
    "arm64-apple-macosx14.0",
    "-swift-version",
    "5",
    "-O",
    "apple/Sync.swift",
    "webapp/Mobile.swift",
    "-o",
    join(root, "exchange"),
  ],
  { stdio: "inherit" },
);
console.log("Home Screen edition", release, config.url);
