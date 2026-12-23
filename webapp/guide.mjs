import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { X509Certificate } from "node:crypto";
process.umask(0o077);
const dir = join(homedir(), "Library/Application Support/Wayfare Mobile");
const config = JSON.parse(readFileSync(join(dir, "settings.json")));
const out = process.argv[2] || "../Private";
mkdirSync(out, { recursive: true });
const cert = join(dir, "Wayfare Home.cer");
if (
  new X509Certificate(readFileSync(cert)).fingerprint256 !== config.fingerprint
)
  throw Error("The certificate and installation card disagree.");
copyFileSync(cert, join(out, "Wayfare Home.cer"));
writeFileSync(
  join(out, "Wayfare QR.png"),
  Buffer.from(config.qr.split(",")[1], "base64"),
);
const icon = readFileSync(join(dir, "site/icon-192.png")).toString("base64");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Install Wayfare on your iPhone</title>
<style>
*{box-sizing:border-box}body{font:16px/1.5 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;background:#f7f6f2;color:#172638;margin:0;padding:36px 18px}main{max-width:920px;margin:auto}header{display:flex;align-items:center;gap:12px;font-size:24px;letter-spacing:-1px;font-weight:750}header img{border-radius:12px}header small{margin-left:auto;font-size:11px;letter-spacing:1.6px;color:#627268}h1{font-size:clamp(34px,5vw,51px);line-height:1.08;letter-spacing:-.045em;margin:26px 0 12px}h2{margin:0;font-size:19px;letter-spacing:-.4px}p{margin:6px 0 0;color:#405065}b{color:#172638}section{margin:24px 0 16px;display:grid;grid-template-columns:1fr 300px;align-items:start;gap:18px}article,aside,details{background:white;border:1px solid #e6e5de;border-radius:22px;padding:24px}article{display:grid;gap:20px}.step{display:grid;grid-template-columns:32px 1fr;gap:12px}.num{border-radius:11px;width:32px;height:32px;display:grid;place-items:center;background:#ffede8;color:#c23f25;font-weight:750}aside{background:#142941;color:white;text-align:center}aside p,aside small{color:#dce2ee}.qr{display:block;max-width:100%;width:214px;margin:15px auto;border-radius:12px}aside a{color:#fff;font-size:13px;font-weight:600;overflow-wrap:anywhere}a{color:#ab3b24;text-underline-offset:3px}summary{cursor:pointer;font-weight:700}details{padding:16px 22px;margin-top:12px}code{display:block;margin:10px 0 0;padding:13px;background:#f3f5f8;border-radius:10px;overflow-wrap:anywhere;font:13px/1.6 ui-monospace,monospace}.check{border-top:1px solid #dce4e0;padding:16px 0 0}.check strong{color:#186246}footer{color:#5b6777;font-size:14px;margin-top:22px}@media(max-width:760px){body{padding-top:22px}section{grid-template-columns:1fr}article,aside{padding:18px}.step{gap:8px}header small{letter-spacing:1px;font-size:10px}}@media print{body{background:white;padding:0;font-size:13px}aside,aside a,aside p{color:#162638;background:white}details{break-inside:avoid}}
</style></head><body><main>
<header><img width="45" alt="" src="data:image/png;base64,${icon}">Wayfare <small>PRIVATE INSTALLATION</small></header>
<h1>Take Wayfare on your iPhone</h1>
<p>Keep your Mac awake and signed in. Use the same trusted Wi-Fi on both devices.</p>
<section><article>
<div class="step"><div class="num">1</div><div><h2>AirDrop the certificate</h2><p>In Wayfare on your Mac press <b>⌘S</b> and click <b>Show certificate in Finder</b>. Select only <b>Wayfare Home.cer</b>. Choose Share → AirDrop and send it to your own iPhone.</p></div></div>
<div class="step"><div class="num">2</div><div><h2>Verify and trust it on your phone</h2><p>Open <b>Settings → Profile Downloaded</b>. Check that the certificate is <b>${config.issuer}</b> and matches the fingerprint shown on your Mac. Install it, then go to <b>Settings → General → About → Certificate Trust Settings</b> and enable trust for this certificate only. This changes device-wide trust. Stop if the source or fingerprint differs.</p></div></div>
<div class="step"><div class="num">3</div><div><h2>Install from Safari</h2><p>Scan the QR code with Camera and open it in Safari. Allow Local Network access if requested. Wait for <b>Planner cached</b>. Choose <b>Share → Add to Home Screen</b>, leave <b>Open as Web App</b> on if shown, then tap <b>Add</b>.</p></div></div>
<div class="step"><div class="num">4</div><div><h2>Pair the new Home Screen icon</h2><p>Open the new Wayfare icon. On the Mac click <b>New iPhone code</b>. Enter the 16 characters on your iPhone and tap <b>Pair with Mac</b>. The code expires after 15 minutes and works once. Keep it private.</p></div></div>
<div class="check"><strong>Before you leave</strong><p>In <b>More → Mac sync &amp; offline access</b> check that all documents are readable. Turn on airplane mode with Wi-Fi off, close the app, reopen it, and try opening a receipt. Save a trip ZIP in Files under On My iPhone.</p></div></article>
<aside><h2>Scan after step 2</h2><img class="qr" alt="Local Wayfare address" src="${config.qr}"><a href="${config.url}">${config.url}</a><p>The QR code opens the installation page. Your trip requires the one-time code.</p></aside></section>
<details><summary>Verify the certificate</summary><p>Compare this SHA-256 fingerprint with the profile details on the iPhone. AirDrop only the .cer file, never the server key. If Safari reports a certificate warning, stop and check the name, fingerprint and trust settings. The server certificate expires on ${new Date(config.expires).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}.</p><code>${config.fingerprint}</code></details>
<details><summary>Offline use and automatic sync</summary><p>Saved trip details, receipt texts, budgeting, editing and included map areas work offline. Online searches, live reports and new directions need connectivity. The Mac helper starts at login. Foreground the iPhone app on the same private Wi-Fi, finish any open edit form and allow about 30 seconds. Check the last connection or tap Sync now. The Mac app can be closed.</p><p>If both devices edited one trip while apart, check My trips for an iPhone copy. Messages are limited to 48 MiB including encoding. Clearing website storage or deleting the icon can lose edits that haven’t synced. The original airline tickets are still needed for travel.</p></details>
<details><summary>If the Mac is unreachable</summary><p>Use your home Wi-Fi with both devices on the same network. Some guest networks block connections between devices. Keep your Mac signed in and awake. If you change its local hostname, the existing certificate and installed address need updating. Keep your backup before making changes.</p><p>To unlink a phone, press ⌘S on the Mac and choose Revoke web access. This leaves the offline copy on the phone. To remove the certificate, find the matching profile in Settings → General → VPN &amp; Device Management. Removing it prevents future HTTPS connections to the Mac.</p></details>
<footer>Apple instructions for <a href="https://support.apple.com/en-us/102400">installing a profile</a>, <a href="https://support.apple.com/en-us/102390">verifying trust</a> and <a href="https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios">adding the app to your Home Screen</a>.</footer></main></body></html>`;
writeFileSync(join(out, "Install Wayfare on iPhone.html"), html);
