import { pocket } from "../src/pocket.ts";
import fs from "node:fs";
import { resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { validate } from "../src/validation.ts";
import { createHash } from "node:crypto";
let [source, dest] = process.argv.slice(2);
if (
  !source ||
  !dest ||
  !dest.endsWith(".html") ||
  resolve(dest) === resolve("dist/index.html")
)
  throw Error("Pass a trusted trip ZIP and a separate output HTML path.");
const blob = fs.readFileSync(source);
const data = unzipSync(blob);
const t = validate(JSON.parse(strFromU8(data["trip.json"])));
for (const f of t.files)
  if (data["files/" + f.id]?.length !== f.size)
    throw Error("Missing attachment");
const key = createHash("sha256").update(blob).digest("hex").slice(0, 24);
const script =
  '<script type="application/octet-stream" id="wayfare-archive" data-snapshot="' +
  key +
  '">' +
  blob.toString("base64") +
  "</script>";
const html = fs.readFileSync("dist/index.html", "utf8");
fs.writeFileSync(
  dest,
  html.replace(
    "<head>",
    '<head>\n<meta name="referrer" content="no-referrer">' + script,
  ),
  { mode: 0o600 },
);
console.log(
  "Standalone copy ready with " +
    t.days.length +
    " days and " +
    t.files.length +
    " files.",
);

if (process.argv[4])
  fs.writeFileSync(process.argv[4], pocket(t), { mode: 0o600 });
