import test from "node:test";
import assert from "node:assert/strict";
import {
  newTrip,
  visit,
  schedule,
  ledger,
  allocate,
  unit,
  leg,
  roads,
  roadID,
  localMinute,
  optimize,
} from "../src/domain.ts";
function build() {
  let t = newTrip(
    "Paris",
    "Paris",
    "2027-06-12",
    2,
    "Europe/Paris",
    ["Mo", "Leo", "Anne"],
    "EUR",
  );
  let [a, b, c] = (t.places = ["Hotel", "Café", "Museum"].map((name, k) => ({
    id: name,
    name,
    address: "",
    kind: "Place",
    lat: 48.85,
    lng: 2.3 + k / 100,
  })));
  let [start, coffee, fixed] = (t.days[0].stops = [
    visit(a, "", 1),
    visit(b, "", 20),
    visit(c, "10:00", 60),
  ]);
  for (let [x, y, min] of [
    [a, b, 17],
    [b, c, 17],
    [a, c, 19],
    [c, b, 17],
  ])
    roads[roadID(x, y, "Walk")] = { min, km: 1, path: [] };
  return { t, d: t.days[0], a, b, c, start, coffee, fixed };
}
test("timed entry has 5 minutes spare, 20 minute delay can be repaired without changing ticket", () => {
  let { t, d, start, fixed, coffee } = build(),
    initial = JSON.stringify(t);
  assert.equal(schedule(t, d).at(-1).arrival, 595);
  assert.equal(schedule(t, d, d.stops, 20).at(-1).late, 15);
  let plan = optimize(t, d, 20);
  assert.equal(plan.valid, true);
  assert.deepEqual(plan.order, [start, fixed, coffee]);
  assert.deepEqual(plan.excluded, []);
  assert.equal(schedule(t, d, plan.order, 20)[1].arrival, 580);
  assert.equal(JSON.stringify(t), initial);
});
test("60 minute delay leaves 20 min deficit even with detour removed", () => {
  let { t, d } = build(),
    plan = optimize(t, d, 60);
  assert.equal(plan.valid, false);
  assert.equal(schedule(t, d, plan.order, 60)[1].late, 20);
});
test("manual duration is tied to its origin", () => {
  let { a, b, start, coffee, fixed } = build();
  coffee.from = start.id;
  coffee.manual = 34;
  assert.equal(leg(a, b, start, coffee).min, 34);
  assert.equal(leg(a, b, fixed, coffee).min, 17);
});
test("missing coordinates require explicit duration", () => {
  let { t, d, b } = build();
  delete b.lng;
  assert.equal(schedule(t, d)[1].error, "Set travel time");
});
test("buffer, closing hours and fixed times", () => {
  let { t, d, b } = build();
  b.closes = "09:22";
  d.buffer = 4;
  let rows = schedule(t, d);
  assert.equal(rows[1].error, "After closing");
  assert.equal(rows[2].late, 3);
});
test("DST gaps and ambiguous times are flagged, local time converted across zones", () => {
  assert.ok(
    Number.isNaN(
      localMinute(
        "2027-03-14",
        "America/New_York",
        "02:30",
        "America/New_York",
      ),
    ),
  );
  assert.ok(
    Number.isNaN(
      localMinute(
        "2027-11-07",
        "America/New_York",
        "01:30",
        "America/New_York",
      ),
    ),
  );
  assert.equal(
    localMinute("2027-06-12", "Europe/Paris", "10:00", "Europe/London"),
    540,
  );
});
test("expense rounding, refunds and settlement do not inflate personal costs", () => {
  let { t } = build();
  let [a, b, c] = t.members.map((p) => p.id),
    shares = { [a]: 1, [b]: 1, [c]: 1 };
  assert.equal(unit("JPY"), 1);
  for (let n = -502; n <= 502; n++)
    assert.equal(
      Object.values(allocate(n, shares)).reduce((s, v) => s + v, 0),
      n,
    );
  let expense = { amount: 60.01, paid: 30.01, rate: 1, shares, by: a };
  t.costs.push(expense, { ...expense, amount: -6, paid: -6 });
  let { total, paid, settlements } = ledger(t);
  assert.equal(total, 54.01);
  assert.equal(paid, 24.01);
  for (let x of settlements)
    t.costs.push({
      by: x.by,
      rate: 1,
      amount: x.amount,
      paid: x.amount,
      shares: { [x.to]: 1 },
      transfer: true,
    });
  assert.deepEqual(ledger(t).settlements, []);
  assert.equal(ledger(t).total, total);
});
