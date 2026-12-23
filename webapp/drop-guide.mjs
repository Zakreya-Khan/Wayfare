import QRCode from "qrcode";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
process.umask(0o077);
const [url, output, config] = process.argv.slice(2);
if (!/^https:\/\/[a-z0-9.-]+\/?$/.test(url))
  throw Error("Supply the HTTPS origin only");
const png = await QRCode.toBuffer(url, {
  width: 550,
  margin: 4,
  errorCorrectionLevel: "M",
});
const qr = "data:image/png;base64," + png.toString("base64");
writeFileSync(config, JSON.stringify({ url, qr }));
writeFileSync(join(output, "Wayfare QR.png"), png);
writeFileSync(
  join(output, "Install Wayfare on iPhone.html"),
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Wayfare · Install on iPhone</title>
<style>
*{box-sizing:border-box}body{background:#fff6eb;color:#192c44;font:17px/1.5 system-ui;margin:0;padding:5vw 16px}main{background:white;max-width:780px;margin:auto;padding:clamp(20px,5vw,48px);border-radius:25px;box-shadow:0 12px 42px #37271a10}header{color:#be462d;font-weight:700;letter-spacing:2px;font-size:13px}h1{letter-spacing:-1.6px;line-height:1.1}a{color:#154b65;overflow-wrap:anywhere}img{width:218px;float:right;margin-left:16px;border:1px solid #ece6e0;border-radius:12px}ol{padding-left:22px}li{margin-bottom:12px}aside{background:#f3f7f6;border-radius:16px;padding:16px}small{color:#48566a;display:block;margin-top:18px}@media(max-width:620px){img{float:none;display:block;margin:auto}}
</style><main><header>WAYFARE &nbsp; / &nbsp; PERSONAL EDITION</header>
<h1>Take Wayfare offline</h1>
<img alt="Scan to open the installer in Safari" src="${qr}"/>
<ol><li>Scan with your iPhone Camera. Open in <b>Safari</b> and sign in if prompted.</li>
<li>Tap <b>Share → Add to Home Screen</b>. Turn on <b>Open as Web App</b> if offered. Tap <b>Add</b>.</li>
<li>Open the new Wayfare icon while online. Sign in again if asked. Wait for <b>Ready offline on this device</b>.</li>
<li>On your Mac, open Wayfare. Press <b>⌘S → Prepare AirDrop file → Share via AirDrop</b>. Select your iPhone.</li>
<li>Save the ZIP to <b>Files → On My iPhone</b>. Leave it zipped. Open the Wayfare icon, tap <b>Import AirDrop ZIP</b>, review your trips and files, then tap <b>Import selected trips</b>.</li></ol>
<aside><b>Send changes back</b><br>In Wayfare choose More → AirDrop &amp; offline access → Prepare AirDrop file. Share via AirDrop or save the ZIP and share it from Files. On the Mac press ⌘S and import it from Downloads. Transfer changes before editing on your other device.</aside>
<small>Test in airplane mode before departure. Keep your Mac backup. ZIPs contain private, unencrypted documents. The install link contains no trip data.<br><a href="${url}">${url}</a></small></main></html>`,
);
