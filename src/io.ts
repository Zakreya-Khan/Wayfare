import { isHome, isApple, isPhone, host, encodeBlob } from "./local";
import { scheduleCards, projected, local } from "./travel";
import { validate } from "./validation";
import { native, sendFile } from "./device";
import { get, set } from "./local";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { DateTime as DT } from "luxon";
import {
  uid,
  schedule,
  dateOf,
  dateText,
  venue,
  roads,
  roadID,
  leg,
  type Venue,
  type Trip,
} from "./domain";
export function download(data: any, name: string, mime = "text/plain") {
  if (isApple) {
    void encodeBlob(
      data instanceof Blob ? data : new Blob([data], { type: mime }),
    )
      .then((value) => host("export", { name, value }))
      .catch(() =>
        alert("Unable to save the file. Check disk space and try again."),
      );
    return;
  }
  if (native) {
    void sendFile(
      data instanceof Blob ? data : new Blob([data], { type: mime }),
      name,
    ).catch(() => alert("File sharing was cancelled or unavailable."));
    return;
  }
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const esc = (s: any) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const urlFor = (p: Venue, apple = isPhone || isHome) =>
  (apple
    ? "https://maps.apple.com/?daddr="
    : "https://www.google.com/maps/dir/?api=1&destination=") +
  encodeURIComponent(p.lat != null ? p.lat + "," + p.lng : p.address || p.name);
export const pretty = (t: Trip, ii = -1, notes = false) =>
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
  esc(t.name) +
  "</title><style>body{max-width:740px;padding:5%;margin:auto;font:16px/1.65 system-ui;color:#223145}section{break-inside:avoid}h1{font-size:36px}h2{border-bottom:2px solid #f05438}div{margin:18px 0}a{color:#144e99}small{font-size:14px;color:#56667b}strong{color:#d84521}</style><strong>WAYFARE &nbsp; / &nbsp; ITINERARY</strong><h1>" +
  esc(t.name) +
  "</h1>" +
  esc(t.zone) +
  t.days
    .map((d, i) =>
      ii !== -1 && ii !== i
        ? ""
        : "<section><h2>Day " +
          (i + 1) +
          " &nbsp; " +
          esc(dateText(dateOf(t, i))) +
          "</h2>" +
          scheduleCards(t, i)
            .map((b) => {
              let e = projected(b, dateOf(t, i));
              return (
                "<div><b>" +
                esc(e.name) +
                "</b><br>" +
                esc(e.time) +
                " · " +
                esc(e.address) +
                "</div>"
              );
            })
            .join("") +
          schedule(t, d)
            .map(
              ({ s, p, time, finish, l, zone }) =>
                "<div>" +
                (l
                  ? "<small>" +
                    esc(l.mode) +
                    " · " +
                    (l.min != null
                      ? (l.est ? "~" : "") + l.min + " min"
                      : "Check duration") +
                    "</small><br>"
                  : "") +
                "<b>" +
                esc(time + " – " + finish + " · " + p.name) +
                "</b> " +
                (zone !== t.zone ? esc(zone) : "") +
                "<br>" +
                esc(p.address) +
                " " +
                (p.lat != null
                  ? '<a target="_blank" href="' + urlFor(p) + '">Directions</a>'
                  : "") +
                (notes ? "<br>" + esc(s.note) : "") +
                "</div>",
            )
            .join("") +
          "</section>",
    )
    .join("") +
  "<p><small>Shared snapshot · Times can change. Estimated legs are marked ~.</small></p></html>";
export function calendar(t: Trip) {
  if (!t.date) throw Error("Set dates for the trip first");
  let lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wayfare//Itinerary//EN",
  ];
  let clean = (v: string) =>
    String(v)
      .replaceAll("\r", "")
      .replace(/([,;\\])/g, "\\$1")
      .replace(/\r?\n/g, "\\n");
  t.days.forEach((d, i) =>
    schedule(t, d).forEach((r) => {
      let stamp = (m: number) =>
        DT.fromISO(dateOf(t, i), { zone: t.zone })
          .plus({ minutes: m })
          .toUTC()
          .toFormat("yyyyMMdd'T'HHmmss'Z'");
      if (!Number.isFinite(r.begin) || r.error)
        throw Error("Resolve all timing issues before exporting");
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + r.s.id + "@wayfare",
        "DTSTAMP:" + DT.utc().toFormat("yyyyMMdd'T'HHmmss'Z'"),
        "DTSTART:" + stamp(r.begin),
        "DTEND:" + stamp(r.end),
        "SUMMARY:" + clean(r.p.name),
        "LOCATION:" + clean(r.p.address),
        "END:VEVENT",
      );
    }),
  );
  for (let b of t.bookings.filter(
    (b) =>
      b.timeline !== false &&
      !t.days.some((d) => d.stops.some((s) => s.booking === b.id)),
  )) {
    let stamp = (x: DT) => x.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    let a = local(b),
      z = local(b, true);
    if (!a.isValid) continue;
    let timed = !!b.time;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + clean(b.id) + "@wayfare",
      "DTSTAMP:" + stamp(DT.utc()),
      timed
        ? "DTSTART:" + stamp(a)
        : "DTSTART;VALUE=DATE:" + a.toFormat("yyyyMMdd"),
      timed
        ? "DTEND:" + stamp(b.finish && z > a ? z : a.plus({ minutes: 30 }))
        : "DTEND;VALUE=DATE:" +
            (z > a ? z : a.plus({ days: 1 })).toFormat("yyyyMMdd"),
      "SUMMARY:" + clean(b.name),
      "LOCATION:" + clean(b.address || ""),
      "END:VEVENT",
    );
  }
  download(
    [...lines, "END:VCALENDAR", ""].join("\r\n"),
    "Itinerary.ics",
    "text/calendar",
  );
}
export async function packEntries(t: Trip) {
  let out: any = { "trip.json": strToU8(JSON.stringify(validate(t))) };
  const paths: Record<string, any> = {};
  for (const d of t.days)
    for (let i = 1; i < d.stops.length; i++) {
      const key = roadID(
        venue(t, d.stops[i - 1]),
        venue(t, d.stops[i]),
        d.stops[i].mode || "Walk",
      );
      if (roads[key]) paths[key] = roads[key];
    }
  if (Object.keys(paths).length)
    out["paths.json"] = strToU8(JSON.stringify(paths));
  if (
    t.files.reduce(
      (a, f) => a + f.size,
      out["trip.json"].length + (out["paths.json"]?.length || 0),
    ) > 500e6
  )
    throw Error(
      "Over 500 MB. Save large files separately and remove them from the trip first.",
    );
  for (let f of t.files) {
    let data = await get("file:" + f.id);
    if (!data) throw Error("Missing file: " + f.name);
    out["files/" + f.id] = new Uint8Array(await data.arrayBuffer());
  }
  return out as Record<string, Uint8Array>;
}
export async function pack(t: Trip) {
  return zipSync(await packEntries(t), { level: 1 });
}
export async function backup(t: Trip) {
  download(await pack(t), t.name + " - backup.zip", "application/zip");
}
export async function restore(file: File, preserve = false) {
  if (!file) return;
  let total = 0;
  const z = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (
        f.name !== "trip.json" &&
        f.name !== "paths.json" &&
        !f.name.startsWith("files/")
      )
        return false;
      total += f.originalSize;
      if (f.originalSize > 100e6 || total > 500e6)
        throw Error("Backup is too large for this browser.");
      return true;
    },
  });
  return restoreEntries(z, preserve);
}
export function checkEntries(z: Record<string, Uint8Array>) {
  if (!z["trip.json"]) throw Error("Choose a Wayfare ZIP containing trip.json");
  const t = validate(JSON.parse(strFromU8(z["trip.json"]))) as Trip;
  if (t.files.some((f) => z["files/" + f.id]?.length !== f.size))
    throw Error("Backup has incomplete files");
  return t;
}
export async function restoreEntries(
  z: Record<string, Uint8Array>,
  preserve = false,
) {
  const t = checkEntries(z);
  if (z["paths.json"]) {
    const paths = JSON.parse(strFromU8(z["paths.json"]));
    for (const d of t.days)
      for (let i = 1; i < d.stops.length; i++) {
        const key = roadID(
          venue(t, d.stops[i - 1]),
          venue(t, d.stops[i]),
          d.stops[i].mode || "Walk",
        );
        const r = paths[key];
        if (
          !roads[key] &&
          Number.isFinite(r?.min) &&
          r.min >= 0 &&
          Number.isFinite(r.km) &&
          r.km >= 0 &&
          Array.isArray(r.path) &&
          r.path.every(
            (pt: any) =>
              Array.isArray(pt) &&
              pt.length === 2 &&
              pt.every(Number.isFinite) &&
              Math.abs(pt[0]) <= 90 &&
              Math.abs(pt[1]) <= 180,
          )
        )
          roads[key] = r;
      }
    await set("saved-routes", roads);
  }
  if (!preserve) t.id = uid();
  for (let f of t.files) {
    let data = z["files/" + f.id];
    if (!data) throw Error("Incomplete backup");
    let old = f.id;
    if (preserve) {
      const prior = await get<Blob>("file:" + f.id);
      if (prior) {
        const oldBytes = new Uint8Array(await prior.arrayBuffer());
        if (
          oldBytes.length !== data.length ||
          !data.every((v, i) => oldBytes[i] === v)
        )
          throw Error("Attachment ID conflict. Import as a separate copy.");
        continue;
      }
    } else f.id = uid();
    for (let o of [
      ...t.bookings,
      ...t.journal,
      ...(t.parked || []),
      ...t.days.flatMap((d) => d.stops),
    ])
      if (o.files) o.files = o.files.map((x: string) => (x === old ? f.id : x));
    await set("file:" + f.id, new Blob([data.slice()], { type: f.type }));
  }
  return t;
}
export const kinds = [
  "Landmark",
  "Museum",
  "Park",
  "Café",
  "Restaurant",
  "Monument",
  "Cathedral",
  "Neighborhood",
  "Viewpoint",
  "Activity",
  "Stay",
  "Flight",
  "Train",
  "Bus",
  "Ferry",
  "Car",
  "Place",
];
export const zoneList = [
  ...new Set([
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    "UTC",
    ...(Intl as any).supportedValuesOf("timeZone"),
    "Asia/Kolkata",
    "Europe/Kyiv",
  ]),
].sort() as string[];
export const currencyList = [
  ...new Set([
    "USD",
    "EUR",
    "GBP",
    "CAD",
    "AUD",
    "JPY",
    "INR",
    "AED",
    "PKR",
    ...(Intl as any).supportedValuesOf("currency"),
  ]),
] as string[];
export function pointKey(p: Venue) {
  return p.lat == null
    ? "no:" + p.id
    : [p.lat.toFixed(4), p.lng!.toFixed(4), p.name.trim().toLowerCase()].join(
        "/",
      );
}
export function addVenue(t: Trip, p: Venue) {
  const prev = t.places.find(
    (v) => v.id === p.id || pointKey(v) === pointKey(p),
  );
  if (prev) return prev;
  t.places.push(p);
  return p;
}
export async function search(q: string, bias?: number[]): Promise<Venue[]> {
  const url =
    "https://photon.komoot.io/api/?lang=en&limit=10&q=" +
    encodeURIComponent(q) +
    (bias ? "&lat=" + bias[0] + "&lon=" + bias[1] : "");
  let key = "loc:" + url,
    hit = await get(key);
  if (hit) return hit;
  let res = await fetch(url, { signal: AbortSignal.timeout(8500) });
  if (!res.ok)
    throw Error("Online search unavailable. Use manual entry or the map.");
  let data = await res.json();
  let places = data.features.map((x: any) => {
    let a = x.properties;
    return {
      id: "osm-" + a.osm_type + a.osm_id,
      name: a.name || a.street || q,
      address: [a.housenumber, a.street, a.city, a.state, a.country]
        .filter(Boolean)
        .join(", "),
      kind: kinds.find((k) => k.toLowerCase() === a.osm_value) || "Place",
      lng: x.geometry.coordinates[0],
      lat: x.geometry.coordinates[1],
      source: "OSM",
    };
  });
  if (places.length) await set(key, places);
  return places;
}
export async function fetchLeg(a: Venue, b: Venue, mode: any) {
  const m = ({ Walk: "foot", Bike: "bike", Drive: "car" } as any)[mode];
  if (!m || a.lat == null || b.lat == null)
    throw Error("Set a manual travel time for this leg");
  const key = roadID(a, b, mode);
  if (roads[key]) return roads[key];
  let url =
    "https://routing.openstreetmap.de/routed-" +
    m +
    "/route/v1/driving/" +
    a.lng +
    "," +
    a.lat +
    ";" +
    b.lng +
    "," +
    b.lat +
    "?geometries=geojson&overview=full";
  let res = await fetch(url, { signal: AbortSignal.timeout(9000) }),
    r = (await res.json()).routes?.[0];
  if (!r) throw Error("No route returned. Enter the duration manually.");
  roads[key] = {
    min: Math.round(r.duration / 60),
    km: r.distance / 1000,
    path: r.geometry.coordinates.map((x: number[]) => x.reverse()),
  };
  await set("saved-routes", roads);
  return roads[key];
}
