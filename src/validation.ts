import { z } from "zod";
import { DateTime } from "luxon";
const str = z.string(),
  opt = str.optional(),
  id = str
    .min(1)
    .max(256)
    .regex(/^[a-zA-Z0-9._ ·-]+$/),
  bool = z.boolean(),
  num = z.number();
const date = str.refine(
  (a) => !a || (/^\d{4}-\d{2}-\d{2}$/.test(a) && DateTime.fromISO(a).isValid),
);
const time = str.regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/);
const currency = str.regex(/^[A-Z]{3}$/),
  zone = str.refine((s) => DateTime.now().setZone(s).isValid);
const latitude = num.min(-90).max(90),
  longitude = num.min(-180).max(180);
const image = str.regex(
  /^(?:[A-Za-z0-9_-]*|data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/,
);
const files = z.array(id);
const stop = z.object({
  id,
  place: id,
  start: time,
  mins: num.int().positive(),
  locked: bool,
  note: str,
  mode: z.enum(["Walk", "Bike", "Drive", "Transit"]).optional(),
  from: id.optional(),
  manual: num.nonnegative().optional(),
  visited: bool.optional(),
  files: files.optional(),
  booking: id.optional(),
  price: num.optional(),
  zone: zone.optional(),
});
const place = z
  .object({
    id,
    name: str,
    address: str,
    kind: str,
    pic: image.optional(),
    url: opt,
    memo: opt,
    source: opt,
    zone: zone.optional(),
    opens: time.optional(),
    closes: time.optional(),
    lat: latitude.optional(),
    lng: longitude.optional(),
  })
  .refine((p) => (p.lat == null) === (p.lng == null));
const trip = z.object({
  id,
  name: str,
  destination: str,
  date,
  zone,
  cover: image,
  notes: str,
  budget: num,
  currency,
  sample: bool.optional(),
  sourceName: opt,
  wallet: z.array(z.object({ id, name: str, value: str })).optional(),
  reminders: z
    .array(
      z.object({
        id,
        title: str,
        zone,
        at: str.datetime(),
        url: opt,
        minutes: num.int().min(0).max(1440),
      }),
    )
    .optional(),
  offers: z
    .array(
      z.object({
        id,
        booking: opt,
        query: opt,
        penalty: num.nonnegative().optional(),
        title: str,
        kind: str,
        amount: num.nonnegative(),
        extras: num.nonnegative().optional(),
        currency,
        terms: str,
        checked: str,
        link: opt,
        target: num.optional(),
        people: num.positive(),
        date: opt,
        end: opt,
      }),
    )
    .optional(),
  discussions: z
    .array(
      z.object({
        id,
        author: str,
        text: str,
        day: opt,
        at: str,
        resolved: bool,
      }),
    )
    .optional(),

  home: z.tuple([latitude, longitude]).optional(),
  days: z
    .array(
      z.object({
        id,
        title: str,
        stops: z.array(stop),
        note: str,
        color: str.regex(/^#[0-9a-f]{6}$/i).optional(),
        buffer: num.nonnegative(),
        depart: time,
      }),
    )
    .min(1),
  places: z.array(place),
  parked: z.array(stop).optional(),
  lists: z.array(z.object({ id, title: str, ids: files })).min(1),
  members: z.array(z.object({ id, name: str, pic: image.optional() })).min(1),
  costs: z.array(
    z.object({
      id,
      label: str,
      amount: num,
      currency,
      paid: num,
      rate: num.positive(),
      by: id,
      shares: z.record(id, num.nonnegative()),
      category: str,
      date: str,
      due: str,
      unverified: bool.optional(),
      booking: id.optional(),
      transfer: bool.optional(),
    }),
  ),
  bookings: z.array(
    z.object({
      id,
      name: str,
      type: str,
      date,
      end: date.optional(),
      time: time.optional(),
      finish: time.optional(),
      note: opt,
      ref: opt,
      files,
      address: opt,
      zone: zone.optional(),
      destinationZone: zone.optional(),
      carrier: opt,
      number: opt,
      origin: opt,
      destination: opt,
      pickupCode: opt,
      returnCode: opt,
      location: opt,
      arrivalLocation: opt,
      timeline: bool.optional(),
      policy: opt,
      sourceText: opt,
      arrivalAddress: opt,
      deadline: opt,
      receiptAmount: num.optional(),
      receiptPaid: bool.optional(),
      receiptCurrency: currency.optional(),
      includedWith: opt,
      award: opt,
      flightState: z
        .object({
          state: str,
          checked: str,
          departure: opt,
          arrival: opt,
          gate: opt,
          terminal: opt,
          arrivalGate: opt,
          arrivalTerminal: opt,
          source: str,
        })
        .optional(),
      previous: z.array(str).optional(),
      point: z.tuple([latitude, longitude]).optional(),
      arrivalPoint: z.tuple([latitude, longitude]).optional(),
    }),
  ),
  files: z.array(
    z.object({
      id,
      name: str,
      size: num.nonnegative().max(20000000),
      type: z.enum([
        "text/plain",
        "application/pdf",
        "application/vnd.apple.pkpass",
        "image/jpeg",
        "image/webp",
        "image/png",
      ]),
    }),
  ),
  todos: z.array(
    z.object({
      id,
      name: str,
      list: str,
      done: bool,
      who: opt,
      due: date.optional(),
    }),
  ),
  polls: z.array(
    z.object({
      id,
      name: str,
      votes: z.record(id, str),
      choices: z.array(str),
    }),
  ),
  journal: z.array(z.object({ id, name: str, date, note: str, files })),
});
export function validate(raw: unknown) {
  let result = trip.safeParse(raw);
  if (!result.success)
    throw Error(
      "Unrecognized trip data in " +
        result.error.issues[0].path.join(".") +
        ". Use a Wayfare backup.",
    );
  let t = result.data,
    places = new Set(t.places.map((p) => p.id)),
    keys = new Set(t.files.map((f) => f.id)),
    people = new Set(t.members.map((m) => m.id));
  let stops = [...t.days.flatMap((d) => d.stops), ...(t.parked || [])];
  if (
    stops.some((s) => !places.has(s.place)) ||
    t.lists.some((l) => l.ids.some((i) => !places.has(i))) ||
    [...stops, ...t.journal, ...t.bookings].some((s) =>
      s.files?.some((k) => !keys.has(k)),
    ) ||
    t.costs.some(
      (c) =>
        !people.has(c.by) || Object.keys(c.shares).some((i) => !people.has(i)),
    )
  )
    throw Error("Backup contains broken references.");
  for (let a of [
    t.days,
    stops,
    t.places,
    t.lists,
    t.members,
    t.costs,
    t.bookings,
    t.todos,
    t.polls,
    t.files,
    t.journal,
  ]) {
    if (new Set(a.map((v) => v.id)).size !== a.length)
      throw Error("Backup contains duplicate identifiers.");
  }
  return t;
}
