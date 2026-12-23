import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFlight, normalizeOffers, provider } from "../providers.mjs";
import { createVault } from "../vault.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { newTrip } from "../src/domain.ts";
import {
  air,
  applyStatus,
  dayTime,
  flightFields,
  length,
  issues,
  parseEmail,
  instant,
  projected,
  scheduleCards,
  offerTotal,
  netDrop,
  releaseCalendar,
} from "../src/travel.ts";
const flight = {
  name: "Example flight",
  id: "b",
  type: "Flight",
  date: "2027-04-28",
  end: "2027-04-29",
  zone: "America/New_York",
  destinationZone: "Europe/London",
  time: "21:00",
  finish: "09:00",
  number: "AB 42",
  origin: "JFK",
  destination: "LHR",
  ref: "DUMMY123",
  note: "private",
  files: [],
};
const trip = () =>
  newTrip(
    "Sample",
    "Example",
    "2027-04-28",
    4,
    "America/New_York",
    ["Me"],
    "USD",
  );
test("overnight across time zones, phase-specific car times and sanitized projection", () => {
  assert.equal(length(flight), 420);
  assert.equal(air("lhr")[4], "Europe/London");
  let t = trip();
  t.bookings.push(flight);
  assert.equal(scheduleCards(t, 1)[0], flight);
  assert.equal(scheduleCards(t, 2).length, 0);
  assert.equal(dayTime({ ...flight, type: "Car" }, flight.end), "9:00 AM");
  assert.doesNotMatch(
    JSON.stringify(projected(flight, flight.date)),
    /DUMMY|private/,
  );
});
test("codeshare requires exact route, flight number and date", () => {
  const p = flightFields(flight);
  assert.deepEqual(Object.keys(p).sort(), [
    "date",
    "destination",
    "number",
    "origin",
  ]);
  const data = {
    data: [
      {
        flight: { iata: "BA22", codeshared: { flight_iata: "AB42" } },
        flight_date: flight.date,
        departure: { iata: "JFK", gate: 9 },
        arrival: { iata: "LHR" },
        flight_status: "cancelled",
      },
    ],
  };
  assert.equal(normalizeFlight(data, p).gate, "9");
  for (const override of [
    { origin: "ABE" },
    { date: "2027-04-29" },
    { number: "ZZ12" },
  ])
    assert.throws(() => normalizeFlight(data, { ...p, ...override }), /exact/);
  const t = trip();
  t.bookings = [{ ...flight, flightState: normalizeFlight(data, p) }];
  assert(issues(t).some((x) => x.text.includes("cancelled")));
});
test("status preserves schedule, ignores stale or duplicate events and expires reports", () => {
  const f = { ...flight },
    x = {
      state: "delayed",
      checked: new Date().toISOString(),
      departure: "2027-04-29T02:10:00Z",
      gate: "A",
    };
  assert(applyStatus(f, x));
  assert.equal(instant(f).toFormat("HH:mm"), "22:10");
  assert(!applyStatus(f, { ...x, gate: "B" }));
  assert(!applyStatus(f, { ...x, checked: "2001-01-01", gate: "B" }));
  assert.equal(f.flightState.gate, "A");
  assert.equal(
    instant({ ...f, flightState: { ...x, checked: "2001-01-01" } }).toFormat(
      "HH:mm",
    ),
    "21:00",
  );
});
test("car transfer and missing night flagged with no extra lodging gap on overnight flight", () => {
  const t = trip();
  t.bookings = [
    flight,
    {
      type: "Car",
      date: flight.date,
      end: flight.date,
      returnCode: "JFK",
      finish: "20:55",
      zone: flight.zone,
    },
    { type: "Stay", date: flight.end, end: "2027-04-30" },
  ];
  assert.deepEqual(
    issues(t).map((w) => w.date),
    [flight.date, "2027-04-30"],
  );
  assert.match(issues(t)[0].text, /5 min/);
});
test("price changes require like-for-like terms and known fees and penalties", () => {
  const a = {
    amount: 300,
    extras: 5,
    currency: "EUR",
    people: 2,
    kind: "Stay",
    terms: "suite",
    date: "2027-06-15",
    end: "2027-06-16",
    query: "Paris",
  };
  const b = { ...a, amount: 280, penalty: 15 };
  assert.equal(netDrop(a, b), 5);
  assert.equal(netDrop(a, { ...b, penalty: 25 }), -5);
  for (const k of [
    "extras",
    "penalty",
    "kind",
    "currency",
    "people",
    "date",
    "terms",
    "end",
    "query",
  ])
    assert.equal(netDrop(a, { ...b, [k]: undefined }), null);
  assert.equal(offerTotal({ ...a, extras: undefined }), null);
  assert.equal(
    normalizeOffers(
      {
        properties: [
          {
            name: "A",
            total_rate: { extracted_lowest: 123 },
            link: "javascript:example",
          },
          { name: "B" },
        ],
      },
      "Stay",
    )[0].link,
    undefined,
  );
  assert.equal(
    normalizeOffers(
      {
        best_flights: [
          {
            price: 369,
            flights: [
              {
                flight_number: "AB11",
                departure_airport: { id: "CDG" },
                arrival_airport: { id: "LHR" },
                travel_class: "Economy",
              },
            ],
          },
        ],
      },
      "Flight",
    )[0].amount,
    369,
  );
});
test("email parsing and calendar alert preserve schedule without exposing a link", () => {
  const r = parseEmail(
    "Flight AB42 JFK → LHR\nConfirmation code: TEST01\n2027-04-28 9:00 PM - 2027-04-29 9:00 AM\nTotal paid: $1,000.15",
  );
  assert.equal(r.time, "21:00");
  assert.equal(r.finish, "09:00");
  assert.equal(r.ref, "TEST01");
  assert.equal(r.amount, "1000.15");
  assert.equal(r.origin, "JFK");
  const event = releaseCalendar({
    id: "test",
    title: "Test\nexample",
    minutes: 10,
    at: "2027-06-04T09:00:00+02:00",
    url: "private",
  });
  assert.match(event, /DTSTART:20270604T070000Z/);
  assert.match(event, /TRIGGER:-PT10M/);
  assert.doesNotMatch(event, /private/);
});
test("missing accounts give actionable errors without contacting providers", async () => {
  await assert.rejects(provider("status", {}, {}), /not connected/);
  await assert.rejects(provider("pricing", {}, {}), /not connected/);
  await assert.rejects(provider("assistant", {}, {}), /not configured/);
  const p = await provider("capabilities", {}, { WAYFARE_SERPAPI_KEY: "fake" });
  assert(!JSON.stringify(p).includes("fake"));
});
test("authenticated revisions enforce separate reader and editor rights, retention and revocation", async (t) => {
  const path = mkdtempSync(join(tmpdir(), "wayfare-test-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const vault = createVault(path);
  const profile = () => {
    let cookie = "";
    return (action, opt = {}) =>
      vault(
        { action, ...opt },
        { headers: { cookie } },
        { setHeader: (_, v) => (cookie = v.split(";")[0]) },
      );
  };
  const a = profile(),
    b = profile();
  await a("register", { name: "alex", password: "local-demo-account" });
  await b("register", { name: "blair", password: "another-demo-account" });
  const doc = { title: "Example", payload: "UEsDexample" };
  const {
    saved: { id },
  } = await a("create", doc);
  assert.equal((await b("list")).docs.length, 0);
  await a("grant", { name: "blair", id, role: "reader" });
  assert.equal((await b("pull", { id })).payload, doc.payload);
  await assert.rejects(b("push", { id, ...doc, version: 1 }), /Editing/);
  await a("grant", { name: "blair", id, role: "editor" });
  await b("push", { id, ...doc, version: 1 });
  await assert.rejects(a("push", { id, ...doc, version: 1 }), /newer/);
  for (let version = 2; version <= 10; version++)
    await a("push", { id, ...doc, version });
  assert.equal((await a("list")).docs[0].history.length, 10);
  await assert.rejects(a("pull", { id, version: 1 }), /unavailable/);
  await a("revoke", { name: "blair", id });
  await assert.rejects(b("pull", { id }), /unavailable/);
  await assert.rejects(
    a("deleteAccount", { password: "invalid" }),
    /passphrase/,
  );
  await a("grant", { id, name: "blair", role: "reader" });
  await a("deleteAccount", { password: "local-demo-account" });
  await assert.rejects(b("pull", { id }), /unavailable/);
  await b("logout");
  assert.equal((await a("list")).user, null);
});
