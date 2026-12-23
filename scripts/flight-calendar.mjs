import { readFileSync, writeFileSync } from "node:fs";
import { DateTime as DT } from "luxon";
import { local, route } from "../src/travel.ts";
import { createHash } from "node:crypto";
const data = JSON.parse(readFileSync(process.argv[2]));
const trip = data.trips.find((t) => t.id === data.current);
const stamp = (d) => d.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
const clean = (t) =>
  String(t)
    .replaceAll("\r", "")
    .replace(/([,;\\])/g, "\\$1")
    .replaceAll("\n", "\\n");
const lines = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "CALSCALE:GREGORIAN",
  "PRODID:-//Wayfare//Offline travel//EN",
];
let alarms = 0;
for (const b of trip.bookings) {
  if (!b.date) continue;
  const start = local(b),
    end = local(b, true);
  if (!start.isValid) throw Error("Missing local time");
  const id = createHash("sha256")
    .update(trip.id + "|" + b.id)
    .digest("hex");
  lines.push(
    "BEGIN:VEVENT",
    "UID:" + id + "@wayfare.local",
    "DTSTAMP:" + stamp(DT.utc()),
    "SUMMARY:" + clean(b.name),
  );
  const location = route(b) || b.address || b.location;
  if (location) lines.push("LOCATION:" + clean(location));
  if (b.time)
    lines.push(
      "DTSTART:" + stamp(start),
      "DTEND:" +
        stamp(b.finish && +end > +start ? end : start.plus({ minutes: 30 })),
    );
  else
    lines.push(
      "DTSTART;VALUE=DATE:" + start.toFormat("yyyyMMdd"),
      "DTEND;VALUE=DATE:" +
        (+end > +start ? end : start.plus({ days: 1 })).toFormat("yyyyMMdd"),
    );
  if (b.time && ["Flight", "Train", "Bus", "Ferry"].includes(b.type)) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT2H",
      "DESCRIPTION:Check your departure with the operator",
      "END:VALARM",
    );
    alarms++;
  }
  lines.push("END:VEVENT");
}
lines.push("END:VCALENDAR", "");
function fold(str) {
  let result = "",
    n = 0;
  for (const c of str) {
    const bytes = Buffer.byteLength(c);
    if (n + bytes > 74) {
      result += "\r\n ";
      n = 1;
    }
    result += c;
    n += bytes;
  }
  return result;
}
const content = lines.map(fold).join("\r\n");
if (content.includes("Invalid DateTime")) throw Error("Invalid itinerary time");
writeFileSync(process.argv[3], content, { mode: 0o600 });
console.log(
  trip.bookings.length,
  "calendar events and",
  alarms,
  "departure alarms",
);
