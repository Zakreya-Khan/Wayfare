import test from "node:test";
import assert from "node:assert/strict";
import { reminders } from "../src/alerts.ts";
test("Zoned departures and custom alerts respect advance notice, DST, the past, opt-out and queue cap", () => {
  const t = {
    id: "trip",
    reminders: [
      { id: "r", at: "2027-07-01T11:30:00Z", minutes: 30, title: "Check in" },
    ],
    bookings: [
      {
        id: "b",
        type: "Flight",
        date: "2027-07-01",
        time: "10:00",
        zone: "America/New_York",
        number: "Test",
      },
    ],
  };
  const alerts = reminders([t], 120, 0);
  assert.deepEqual(
    alerts.map((x) => x.at * 1000),
    [Date.parse("2027-07-01T11:00:00Z"), Date.parse("2027-07-01T12:00:00Z")],
  );
  assert.equal(reminders([t], 0, 0).length, 0);
  assert.equal(reminders([t], 60, Date.parse("2028-01-01")).length, 0);
  assert.equal(reminders(Array(45).fill(t), 60, 0).length, 60);
});
