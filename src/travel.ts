import { DateTime as D } from "luxon";
import airports from "./airports.json" with { type: "json" };
import {
  dateOf,
  minute,
  clock,
  span,
  schedule,
  type Trip,
  type Venue,
} from "./domain.ts";
export const air = (code: string) =>
  Object.hasOwn(airports, String(code || "").toUpperCase())
    ? ((airports as any)[String(code || "").toUpperCase()] as [
        string,
        string,
        number,
        number,
        string,
      ])
    : undefined;
export const local = (b: any, end = false) => {
  const zone = end ? b.destinationZone || b.zone : b.zone;
  const tm = end ? b.finish : b.time,
    day = end ? b.end || b.date : b.date;
  return D.fromISO(day + "T" + (tm || "00:00"), { zone });
};
export const length = (b: any) =>
  Math.round(local(b, true).diff(local(b), "minutes").minutes);
export const instant = (b: any, end = false) => {
  let e = stale(b.flightState)
    ? null
    : end
      ? b.flightState?.arrival
      : b.flightState?.departure;
  return e && D.fromISO(e).isValid
    ? D.fromISO(e).setZone(end ? b.destinationZone || b.zone : b.zone)
    : local(b, end);
};
export function stale(state: any, now = Date.now()) {
  if (!state) return false;
  const age = now - Date.parse(state.checked);
  return !Number.isFinite(age) || age < -60000 || age > 6 * 3600000;
}
export function dayTime(b: any, date: string) {
  if (!date || b.date === b.end || !b.end || timed(b)) return when(b);
  const v = b.date === date ? b.time : b.end === date ? b.finish : null;
  return v ? clock(minute(v)) : "";
}
export const timed = (b: any) =>
  b.time && b.finish && b.type !== "Stay" && b.type !== "Car";
export const when = (b: any) =>
  [b.time ? clock(minute(b.time)) : "", b.finish ? clock(minute(b.finish)) : ""]
    .filter(Boolean)
    .join(" – ") +
  (b.end && b.date !== b.end && timed(b)
    ? " +" + Math.round(D.fromISO(b.end).diff(D.fromISO(b.date), "days").days)
    : "");
export const route = (b: any) =>
  b.origin && b.destination
    ? b.origin + " → " + b.destination
    : b.location && b.arrivalLocation
      ? b.location + " → " + b.arrivalLocation
      : b.address;
export const webURL = (url?: string) =>
  url && /^https:\/\//i.test(url) ? url : undefined;
export function scheduleCards(t: Trip, index: number, all = false) {
  const date = dateOf(t, index);
  return t.bookings
    .filter(
      (b) =>
        b.timeline !== false &&
        (all || (!!date && b.date <= date && (b.end || b.date) >= date)) &&
        !t.days.some((d) => d.stops.some((s) => s.booking === b.id)),
    )
    .sort((a, b) =>
      (a.date === date ? a.time || "23:59" : "00:00").localeCompare(
        b.date === date ? b.time || "23:59" : "00:00",
      ),
    );
}
export const phase = (b: any, date: string) => {
  const start = b.date === date,
    end = b.end === date;
  return b.type === "Stay"
    ? start && end
      ? "Day stay"
      : start
        ? "Check in"
        : end
          ? "Check out"
          : "Staying overnight"
    : b.type === "Car"
      ? start && end
        ? "Pick up & return"
        : start
          ? "Pick up"
          : end
            ? "Return"
            : "Rental active"
      : b.end && b.end !== b.date
        ? start
          ? "Departure"
          : end
            ? "Arrival"
            : "In transit"
        : b.type;
};
export const projected = (b: any, date: string) => ({
  name: b.name,
  time: [phase(b, date), dayTime(b, date)].filter(Boolean).join(" · "),
  address: b.type === "Flight" ? route(b) : b.address || "",
});
export function pointsFor(b: any) {
  const pair = [b.origin || b.pickupCode, b.destination || b.returnCode];
  return pair
    .map((code, i) => {
      const loc = air(code),
        pt = loc ? [loc[2], loc[3]] : i ? b.arrivalPoint : b.point;
      if (!pt) return null;
      return {
        id: b.id + i,
        name: loc
          ? code + " · " + loc[0]
          : i
            ? b.arrivalLocation || b.name
            : b.location || b.name,
        lat: pt[0],
        lng: pt[1],
        address: loc?.[1] || b.address || "",
        kind: b.type,
      } as Venue;
    })
    .filter(Boolean) as Venue[];
}
export function issues(t: Trip) {
  const warnings: { date: string; text: string; b?: any }[] = [];
  const tell = (b: any, text: string) =>
    warnings.push({ date: b.date, text, b });
  const flights = t.bookings
    .filter((b) => b.type === "Flight" && b.time)
    .sort((a, b) => +instant(a) - +instant(b));
  for (let [i, b] of flights.entries()) {
    if (stale(b.flightState))
      tell(
        b,
        b.name +
          " · Last report is over six hours old. Refresh before relying on it.",
      );
    if (
      ["cancelled", "canceled", "diverted"].includes(
        b.flightState?.state?.toLowerCase(),
      )
    )
      tell(
        b,
        b.name + " · " + b.flightState.state + " — review onward bookings.",
      );
    if (b.finish && length(b) <= 0)
      tell(b, b.name + " · Check arrival date and local time zones.");
    let p = flights[i - 1];
    if (p?.finish && p.destination && b.origin && p.destination === b.origin) {
      let gap = instant(b).diff(instant(p, true), "minutes").minutes;
      if (gap < 90)
        tell(
          b,
          b.origin +
            " connection · " +
            (gap < 0
              ? "Flights overlap"
              : Math.floor(gap) + " min between flights") +
            ". Confirm your transfer.",
        );
    }
    for (let car of t.bookings.filter(
      (c) =>
        c.type === "Car" &&
        c.finish &&
        c.end === b.date &&
        (!c.returnCode || !b.origin || c.returnCode === b.origin),
    )) {
      let gap = Math.round(
        instant(b).diff(local(car, true), "minutes").minutes,
      );
      if (gap < 120)
        tell(
          b,
          (b.origin || "Airport") +
            " · Rental return " +
            (gap < 0 ? -gap + " min after" : gap + " min before") +
            " departure. Review return time and airport check-in.",
        );
    }
  }
  const stays = t.bookings.filter((b) => b.type === "Stay");
  for (let i = 0; i < t.days.length; i++) {
    let date = dateOf(t, i);
    if (!date) continue;
    if (
      i < t.days.length - 1 &&
      stays.length &&
      !stays.some((b) => b.date <= date && b.end > date) &&
      !flights.some((b) => b.date <= date && b.end > date)
    ) {
      const evening = flights.some(
        (b) => b.date === dateOf(t, i + 1) && b.time < "05:00",
      );
      if (!evening)
        warnings.push({ date, text: "No lodging listed for this night." });
    }
    if (!t.days[i].stops.length) continue;
    const rows = schedule(t, t.days[i]);
    for (let b of t.bookings.filter(timed)) {
      const a = instant(b),
        z = instant(b, true);
      if (
        rows.some((r) => {
          if (r.s.booking === b.id) return false;
          const base = D.fromISO(date, { zone: t.zone });
          return (
            +base.plus({ minutes: r.begin }) < +z &&
            +base.plus({ minutes: r.end }) > +a
          );
        })
      )
        warnings.push({
          date,
          b,
          text:
            b.name +
            " overlaps a planned stop. Review the day before moving it.",
        });
    }
  }
  return warnings.sort((a, b) => a.date.localeCompare(b.date));
}
export function checklist(t: Trip) {
  const warnings = issues(t);
  const unseen = t.bookings.filter(
    (b) => b.receiptAmount && !t.costs.some((c) => c.booking === b.id),
  );
  return { warnings, unseen };
}
export function acceptStatus(old: any, next: any) {
  if (
    !next?.state ||
    !Number.isFinite(Date.parse(next.checked)) ||
    (old && Date.parse(old.checked) >= Date.parse(next.checked))
  )
    return old;
  return next;
}
export function applyStatus(b: any, next: any) {
  const prev = b.flightState;
  if (acceptStatus(prev, next) === prev) return false;
  if (prev)
    b.previous = [
      ...(b.previous || []),
      [prev.checked, prev.state, prev.gate, prev.departure, prev.arrival]
        .filter(Boolean)
        .join(" · "),
    ].slice(-12);
  b.flightState = next;
  return true;
}
export function netDrop(older: any, current: any) {
  if (
    !compareQuotes(older, current) ||
    current.penalty == null ||
    current.penalty < 0
  )
    return null;
  return (
    Math.round(
      (offerTotal(older)! - offerTotal(current)! - current.penalty) * 100,
    ) / 100
  );
}
export const flightFields = (b: any) => ({
  number: (b.number || "").replace(/\s/g, "").toUpperCase(),
  origin: b.origin,
  destination: b.destination,
  date: b.date,
});
export function flightLink(b: any) {
  let d = D.fromISO(b.date),
    code = flightFields(b).number;
  return (
    "https://www.flightstats.com/v2/flight-tracker/" +
    encodeURIComponent(code.slice(0, 2)) +
    "/" +
    encodeURIComponent(code.slice(2)) +
    "?year=" +
    d.year +
    "&month=" +
    d.month +
    "&date=" +
    d.day
  );
}
export function offerTotal(q: any) {
  return q.extras == null ? null : q.amount + q.extras;
}
export function compareQuotes(a: any, b: any) {
  return (
    a.kind === b.kind &&
    a.query === b.query &&
    a.currency === b.currency &&
    a.people === b.people &&
    a.terms === b.terms &&
    a.date === b.date &&
    a.end === b.end &&
    a.booking === b.booking &&
    offerTotal(a) != null &&
    offerTotal(b) != null
  );
}
export function parseEmail(text: string) {
  const get = (r: RegExp) => text.match(r)?.[1]?.trim() || "";
  let code = get(
    /(?:booking (?:number|reference)|confirmation(?: (?:number|code))?|record locator|pnr)\s*[:#-]*\s*([a-z\d-]{5,18})\b/i,
  );
  const route = text.match(/\b([A-Z]{3})\s*(?:→|–|to|->|-)\s*([A-Z]{3})\b/),
    num = get(/\b((?:[A-Z][A-Z0-9]|[0-9][A-Z])\s?\d{2,4})\b/),
    dates = text.match(/\d{4}-\d{2}-\d{2}/g) || [],
    times = text.match(/\b\d{1,2}:\d{2}\s*(?:am|pm)?/gi) || [];
  const time = (v: string) => {
    if (!v) return "";
    let x = v.trim().replace(/\s/g, "").toUpperCase(),
      d = D.fromFormat(x, /M$/.test(x) ? "h:mma" : "H:mm", { locale: "en-US" });
    return d.isValid ? d.toFormat("HH:mm") : "";
  };
  let value = get(
    /(?:total (?:paid|price|cost)|grand total|payment total|total)\s*[:\t ]*\s*(?:USD|US|EUR|GBP|PEN)?\s*[$€£]?\s*([\d,.]+)/i,
  );
  return {
    type:
      route || /\bflight\b/i.test(text)
        ? "Flight"
        : /hotel|check-in|lodging/i.test(text)
          ? "Stay"
          : /rental|rent a car/i.test(text)
            ? "Car"
            : /train|rail/i.test(text)
              ? "Train"
              : "Other",
    name: get(/^(?:subject:\s*)?([^\n]{1,100})/im),
    date: dates[0] || "",
    end: dates[1] || "",
    ref: code,
    time: time(times[0]),
    finish: time(times[1]),
    note: text,
    number: num,
    origin: route?.[1],
    destination: route?.[2],
    amount: value.replaceAll(",", ""),
  };
}

export function releaseCalendar(x: any) {
  const fmt = (d: D) => d.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
  const at = D.fromISO(x.at);
  const title = String(x.title)
    .replace(/\\/g, "\\\\")
    .replace(/[\r\n]+/g, " ")
    .replace(/([,;])/g, "\\$1");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wayfare//Travel reminder//EN",
    "BEGIN:VEVENT",
    "UID:" + x.id + "@wayfare",
    "DTSTAMP:" + fmt(D.utc()),
    "DTSTART:" + fmt(at),
    "DTEND:" + fmt(at.plus({ minutes: 15 })),
    "SUMMARY:" + title,
    "BEGIN:VALARM",
    "TRIGGER:-PT" + x.minutes + "M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + title,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
