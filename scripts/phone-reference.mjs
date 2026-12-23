import { pocket } from "../src/pocket.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
const initial = process.argv[2];
const db = JSON.parse(readFileSync(join(initial, "Library.json")));
const t = db.trips.find((x) => x.id === db.current);
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const rows = t.files
  .map((f, i) => {
    if (f.type !== "text/plain") throw Error("Only text copies are supported.");
    const file = join(
      initial,
      createHash("sha256")
        .update("file:" + f.id)
        .digest("hex") + ".data",
    );
    const bytes = Buffer.from(JSON.parse(readFileSync(file)).data, "base64");
    if (bytes.length !== f.size) throw Error("Incomplete receipt");
    const bookings = t.bookings.filter((b) => b.files.includes(f.id));
    const name =
      bookings.map((b) => b.date + " · " + b.name).join(" / ") || f.name;
    return {
      name,
      i,
      html:
        '<article id="receipt' +
        i +
        '"><h3>' +
        esc(name) +
        "</h3><p>" +
        esc(bytes.toString()) +
        '</p><a href="#receipts">↑ Receipts</a></article>',
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));
let nav =
  '<h2 id="receipts">Receipt copies</h2><nav>' +
  rows
    .map((r) => '<a href="#receipt' + r.i + '">' + esc(r.name) + "</a>")
    .join("") +
  "</nav>";
const html = pocket(t)
  .replace(
    "<nav>",
    '<nav><a href="#receipts">Receipts (' + rows.length + ")</a>",
  )
  .replace(
    "<footer>",
    () => nav + rows.map((r) => r.html).join("") + "<footer>",
  );
writeFileSync(process.argv[3], html, { mode: 0o600 });
