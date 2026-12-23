import { DateTime as DT } from "luxon";
export const uid = () => crypto.randomUUID();
export type Point = { lat?: number; lng?: number };
export type Venue = Point & {
  id: string;
  name: string;
  address: string;
  kind: string;
  pic?: string;
  url?: string;
  memo?: string;
  zone?: string;
  opens?: string;
  closes?: string;
  source?: string;
};
export type Mode = "Walk" | "Drive" | "Transit" | "Bike";
export type Stop = {
  id: string;
  place: string;
  start: string;
  mins: number;
  locked: boolean;
  note: string;
  mode?: Mode;
  from?: string;
  manual?: number;
  visited?: boolean;
  files?: string[];
  booking?: string;
  price?: number;
  zone?: string;
};
export type Day = {
  id: string;
  title: string;
  stops: Stop[];
  note: string;
  color?: string;
  buffer: number;
  depart: string;
};
export type Cost = {
  id: string;
  label: string;
  amount: number;
  currency: string;
  rate: number;
  paid: number;
  by: string;
  shares: Record<string, number>;
  category: string;
  date: string;
  due: string;
  booking?: string;
  transfer?: boolean;
  unverified?: boolean;
};
export type Member = { id: string; name: string; pic?: string };
export type Trip = {
  id: string;
  name: string;
  destination: string;
  date: string;
  zone: string;
  cover: string;
  days: Day[];
  places: Venue[];
  lists: { id: string; title: string; ids: string[] }[];
  members: Member[];
  costs: Cost[];
  budget: number;
  currency: string;
  bookings: any[];
  journal: any[];
  todos: any[];
  polls: any[];
  notes: string;
  files: any[];
  home?: number[];
  sample?: boolean;
  offers?: any[];
  reminders?: any[];
  wallet?: { name: string; value: string; id: string }[];
  sourceName?: string;
  discussions?: any[];
  parked?: Stop[];
};
export const blankDay = (): Day => ({
  id: uid(),
  title: "",
  stops: [],
  note: "",
  depart: "09:00",
  buffer: 0,
});
export const newTrip = (
  name: string,
  destination: string,
  date: string,
  num: number,
  zone: string,
  people: string[],
  currency = "USD",
): Trip => ({
  id: uid(),
  name,
  destination,
  date,
  zone,
  cover: "travel",
  days: Array.from({ length: num }, blankDay),
  places: [],
  lists: [{ id: uid(), title: "Places to explore", ids: [] }],
  members: people.map((name) => ({ id: uid(), name })),
  costs: [],
  budget: 0,
  currency,
  bookings: [],
  journal: [],
  todos: [],
  polls: [],
  notes: "",
  files: [],
});
export const venue = (t: Trip, s: Stop) =>
  t.places.find((v) => v.id === s.place)!;
export const visit = (
  v: Venue,
  start = "",
  mins = 60,
  locked = !!start,
): Stop => ({
  id: uid(),
  place: v.id,
  start,
  mins,
  locked,
  note: "",
  mode: "Walk",
});
export const dateOf = (t: Trip, i: number) =>
  t.date ? DT.fromISO(t.date).plus({ days: i }).toISODate()! : "";
export const dateText = (s: string, fmt = "MMM d, yyyy") =>
  s ? DT.fromISO(s).setLocale("en").toFormat(fmt) : "Flexible dates";
export const clock = (x: number) =>
  Number.isFinite(x)
    ? (Math.floor(x / 60 + 24 * 7) % 12 || 12) +
      ":" +
      String(((x % 60) + 60) % 60).padStart(2, "0") +
      (((x % 1440) + 1440) % 1440 < 720 ? " AM" : " PM") +
      (x >= 1440 ? " +" + Math.floor(x / 1440) : x < 0 ? " −1" : "")
    : "—";
export const minute = (x: string) =>
  x ? Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)) : 0;
export const timeInput = (x: number) =>
  [Math.floor(((x + 1440) % 1440) / 60), ((x % 60) + 60) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export const span = (mins: number) =>
  mins >= 60
    ? Math.floor(mins / 60) +
      " hr" +
      (mins % 60 ? " " + (mins % 60) + " min" : "")
    : mins + " min";
export function distance(a: Point, b: Point) {
  if (a?.lat == null || a?.lng == null || b?.lat == null || b?.lng == null)
    return NaN;
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
            Math.cos(a.lat * rad) *
              Math.cos(b.lat * rad) *
              Math.sin(((a.lng - b.lng) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
export type Road = { min: number; km: number; path: number[][] };
export const roads: Record<string, Road> = {};
export const roadID = (a: Point, b: Point, mode: Mode) =>
  [a.lat, a.lng, b.lat, b.lng, mode].join("/");
export const modes: Mode[] = ["Walk", "Drive", "Transit", "Bike"];
export function leg(a: Venue, b: Venue, prev: Stop, s: Stop) {
  const mode = s.mode || "Walk",
    manual = s.from === prev.id && s.manual != null;
  const road = roads[roadID(a, b, mode)],
    km = road?.km ?? distance(a, b) * 1.26;
  const min = manual
    ? s.manual!
    : (road?.min ??
      (Number.isFinite(km)
        ? Math.round(
            (km * 60) / { Walk: 4.6, Bike: 15, Drive: 32, Transit: 24 }[mode],
          ) + (mode === "Transit" ? 8 : 0)
        : null));
  return { mode, km, min, manual, road, est: !manual && !road };
}
const times = new Map<string, number>();
export function localMinute(
  date: string,
  zone: string,
  tm: string,
  base: string,
) {
  if (!date || !tm) return minute(tm);
  const key = [date, zone, tm, base].join("|");
  if (times.size > 5000) times.clear();
  if (!times.has(key)) times.set(key, uncached(date, zone, tm, base));
  return times.get(key)!;
}
function uncached(date: string, zone: string, tm: string, base: string) {
  if (!date || !tm) return minute(tm);
  const d = DT.fromISO(date + "T" + tm, { zone }),
    zero = DT.fromISO(date, { zone: base });
  if (
    !d.isValid ||
    d.toFormat("HH:mm") !== tm ||
    d.getPossibleOffsets().length > 1
  )
    return NaN;
  return d.diff(zero, "minutes").minutes;
}
export function schedule(
  t: Trip,
  day: Day,
  stops = day.stops,
  delay = 0,
  index = t.days.findIndex((d) => d.id === day.id),
  fast = false,
) {
  let cursor = minute(day.depart) + delay,
    uncertain = false;
  const date = dateOf(t, index),
    zero = date && !fast ? DT.fromISO(date, { zone: t.zone }) : null;
  if (date) cursor = localMinute(date, t.zone, day.depart, t.zone) + delay;
  return stops.map((s, i) => {
    const p = venue(t, s),
      zone = s.zone || p.zone || t.zone,
      prev = stops[i - 1],
      l = prev ? leg(venue(t, prev), p, prev, s) : null;
    const target = localMinute(date, zone, s.start, t.zone),
      open = p.opens ? localMinute(date, zone, p.opens, t.zone) : 0;
    const arrival = cursor + (l ? (l.min ?? 0) + day.buffer : 0);
    const begin =
      s.locked && s.start
        ? target
        : Math.max(arrival, s.start ? target : 0, open);
    const end = begin + s.mins;
    const late = s.locked && s.start ? Math.max(0, arrival - target) : 0;
    const close = p.closes
      ? localMinute(date, zone, p.closes, t.zone) +
        (p.closes <= String(p.opens || "") ? 1440 : 0)
      : Infinity;
    const error =
      !Number.isFinite(begin + arrival) ||
      Number.isNaN(close) ||
      !Number.isFinite(open)
        ? "Check local time or DST"
        : l && l.min == null
          ? "Set travel time"
          : uncertain
            ? "Check earlier travel time"
            : late
              ? late + " min late"
              : begin < open
                ? "Before opening"
                : end > close
                  ? "After closing"
                  : "";
    const display = (n: number) => {
      if (fast) return "";
      if (!zero || !Number.isFinite(n)) return clock(n);
      let dt = zero.plus({ minutes: n }).setZone(zone);
      return (
        dt.setLocale("en").toFormat("h:mm a") +
        (dt.toISODate() !== date ? " " + dt.toFormat("MMM d") : "")
      );
    };
    uncertain = !s.locked && (uncertain || (!!l && l.min == null));
    cursor = end;
    return {
      s,
      p,
      l,
      begin,
      end,
      arrival,
      error,
      late,
      time: display(begin),
      finish: display(end),
      zone,
    };
  });
}
export function optimize(t: Trip, day: Day, delay = 0, keepEnds = false) {
  const fixedThrough = Math.max(
    day.stops.reduce((k, s, i) => (s.visited ? i : k), -1),
    delay > 0 || keepEnds ? 0 : -1,
  );
  const anchor = day.stops.filter(
    (s, i) =>
      s.locked || i <= fixedThrough || (keepEnds && i === day.stops.length - 1),
  );
  const loose = day.stops.filter((x) => !anchor.includes(x));
  const score = (seq: Stop[]) => {
    let rows = schedule(t, day, seq, delay, undefined, true);
    return (
      rows.reduce(
        (v, r) => v + (r.error ? 100000 + (r.late || 0) : 0) + (r.l?.min ?? 0),
        0,
      ) +
      (rows.at(-1)?.end || 0) * 0.03
    );
  };
  let order = anchor.slice(),
    excluded: Stop[] = [];
  for (const s of loose) {
    let best = Infinity,
      plan: Stop[] | null = null;
    for (let i = 0; i <= order.length; i++) {
      if (
        i <= fixedThrough ||
        (keepEnds && day.stops.length > 1 && i === order.length)
      )
        continue;
      const next = [...order.slice(0, i), s, ...order.slice(i)];
      const cost = score(next);
      if (cost < best) {
        best = cost;
        plan = next;
      }
    }
    if (plan && best < 100000) order = plan;
    else excluded.push(s);
  }
  const original = score(day.stops);
  if (
    original < 100000 &&
    (excluded.length || delay || original <= score(order))
  ) {
    order = day.stops.slice();
    excluded = [];
  }
  return {
    order,
    excluded,
    valid: schedule(t, day, order, delay).every((r) => !r.error),
  };
}
export const money = (v: number, c: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: c,
    maximumFractionDigits: 2,
  }).format(v);
export const unit = (c: string) =>
  10 **
  (new Intl.NumberFormat("en", {
    style: "currency",
    currency: c,
  }).resolvedOptions().maximumFractionDigits || 0);
export function allocate(total: number, weights: Record<string, number>) {
  const ids = Object.keys(weights).filter((k) => weights[k] > 0),
    sum = ids.reduce((n, k) => n + weights[k], 0);
  let left = total;
  const out: Record<string, number> = {};
  ids.forEach((k, i) => {
    const share =
      i === ids.length - 1 ? left : Math.trunc((total * weights[k]) / sum);
    out[k] = share;
    left -= share;
  });
  return out;
}
export function ledger(t: Trip) {
  const u = unit(t.currency),
    people = t.members.map((m) => ({ ...m, paid: 0, share: 0, net: 0 }));
  let total = 0,
    paid = 0;
  for (const x of t.costs) {
    let a = Math.round(x.amount * x.rate * u),
      b = Math.round(x.paid * x.rate * u);
    const shares = allocate(a, x.shares),
      spent = allocate(b, x.shares);
    if (!x.transfer) {
      total += a;
      paid += b;
    }
    for (const m of people) {
      let own = m.id === x.by ? b : 0;
      m.net += own - (spent[m.id] || 0);
      if (!x.transfer) {
        m.paid += own;
        m.share += shares[m.id] || 0;
      }
    }
  }
  let balances = people.map((p) => ({ ...p })),
    settlements: { by: string; to: string; amount: number }[] = [];
  for (const p of balances.filter((p) => p.net < 0))
    for (const m of balances.filter((p) => p.net > 0)) {
      const pay = Math.min(-p.net, m.net);
      if (pay > 0) {
        settlements.push({ by: p.id, to: m.id, amount: pay / u });
        p.net += pay;
        m.net -= pay;
      }
    }
  return {
    people: people.map((p) => ({
      ...p,
      paid: p.paid / u,
      share: p.share / u,
      net: p.net / u,
    })),
    total: total / u,
    paid: paid / u,
    settlements,
  };
}
