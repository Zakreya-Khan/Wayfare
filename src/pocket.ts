import { dateOf, dateText, schedule, type Trip } from "./domain.ts";
import { issues, phase, dayTime, route, scheduleCards } from "./travel.ts";

const esc = (s: any) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function pocket(t: Trip) {
  const parts = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Wayfare · ' +
      esc(t.name) +
      '</title><style>body{background:#f7f6f2;color:#172a40;margin:auto;padding:20px 5%;max-width:660px;font:16px/1.5 system-ui;overflow-wrap:anywhere}h1,h2,h3{line-height:1.18;margin:8px 0}h1{font-size:34px}h2{font-size:23px}h3{font-size:17px}small{font-size:13px;color:#586773}strong{color:#ae341e}a{color:#204973;text-decoration:none;font-weight:600}nav{display:flex;gap:6px;flex-wrap:wrap;margin:22px 0}nav a,article{padding:14px;border:1px solid #e3e3e0;background:white;border-radius:14px}nav a{font-size:13px;padding:8px 11px}section{border-top:1px solid #bbb;padding:20px 0 12px}article{margin:10px 0;break-inside:avoid}p{margin:6px 0;white-space:pre-wrap}aside{background:#fff0e7;color:#982f17;padding:12px;border-radius:12px;margin:10px 0}.details{font-size:14px;background:#f3f6fa;padding:7px 9px;border-radius:6px;font-family:ui-monospace,monospace}footer{font-size:13px;margin:24px auto}@media print{body{background:white}nav,section>a{display:none}h2{break-after:avoid}}</style></head><body id="top"><strong>WAYFARE &nbsp; / &nbsp; PRIVATE COPY</strong><h1>' +
      esc(t.name) +
      "</h1><small>" +
      t.days.length +
      " days · " +
      t.bookings.length +
      " bookings · Local times</small><p>Saved itinerary. Confirm times with the operator. Keep original tickets for boarding.</p>",
  ];
  parts.push(
    "<nav>" +
      t.days
        .map(
          (_, i) =>
            '<a href="#d' +
            i +
            '">' +
            esc(dateText(dateOf(t, i), "MMM d") || "Day " + (i + 1)) +
            "</a>",
        )
        .join("") +
      "</nav>",
  );
  const warnings = issues(t);
  for (const [i, d] of t.days.entries()) {
    const date = dateOf(t, i);
    parts.push(
      '<section id="d' +
        i +
        '"><strong>DAY ' +
        (i + 1) +
        " · " +
        esc(dateText(date, "EEE, MMM d, yyyy")) +
        "</strong><h2>" +
        esc(d.title) +
        "</h2>",
    );
    for (const w of warnings.filter((x) => x.date === date))
      parts.push("<aside>" + esc(w.text) + "</aside>");
    for (const b of scheduleCards(t, i)) {
      const details = [phase(b, date), dayTime(b, date)]
        .filter(Boolean)
        .join(" · ");
      parts.push(
        "<article><strong>" +
          esc(details) +
          "</strong><h3>" +
          esc(b.name) +
          "</h3><p>" +
          esc(route(b) || b.location) +
          "</p>" +
          (b.ref
            ? '<p class="details">Confirmation ' + esc(b.ref) + "</p>"
            : "") +
          "</article>",
      );
    }
    for (const r of schedule(t, d))
      parts.push(
        "<article><strong>" +
          esc(r.time) +
          " – " +
          esc(r.finish) +
          "</strong><h3>" +
          esc(r.p.name) +
          "</h3><p>" +
          esc(r.p.address) +
          "</p><p>" +
          esc(r.s.note) +
          "</p></article>",
      );
    if (d.note) parts.push("<p>" + esc(d.note) + "</p>");
    parts.push('<a href="#top">↑ All days</a></section>');
  }
  if (t.wallet?.length || t.notes)
    parts.push(
      "<section><h2>Notes</h2><p>" +
        esc(t.notes) +
        "</p>" +
        (t.wallet ?? [])
          .map(
            (n) =>
              "<article><b>" +
              esc(n.name) +
              "</b><p>" +
              esc(n.value) +
              "</p></article>",
          )
          .join("") +
        "</section>",
    );
  parts.push(
    "<footer>Private reference · " +
      esc(new Date().toLocaleDateString()) +
      " · No automatic updates</footer></body></html>",
  );
  return parts.join("");
}
