import { local, instant } from "./travel.ts";
import type { Trip } from "./domain.ts";
export function reminders(trips: Trip[], minutes: number, now = Date.now()) {
  const rows: { at: number; id: string; title: string; body: string }[] = [];
  if (!minutes) return rows;
  for (const t of trips) {
    for (const r of t.reminders || []) {
      const at = (Date.parse(r.at) - r.minutes * 60000) / 1000;
      if (at > now / 1000)
        rows.push({
          at,
          id: t.id + ".custom." + r.id,
          title: "Wayfare reminder",
          body: r.title,
        });
    }
    for (const b of t.bookings) {
      if (
        !["Flight", "Train", "Bus", "Ferry"].includes(b.type) ||
        !b.date ||
        !b.time
      )
        continue;
      const departure = local(b);
      const estimated = instant(b);
      // Keep the earlier time if the carrier reports a delay.
      const leave = +estimated < +departure ? estimated : departure;
      const at = (+leave - minutes * 60000) / 1000;
      if (at > now / 1000)
        rows.push({
          at,
          id: t.id + ".leave." + b.id,
          title: b.type + " departure",
          body:
            (b.number || b.name) +
            " · " +
            leave.toFormat("MMM d, h:mm a ZZZZ") +
            " · check the operator.",
        });
    }
  }
  return rows.sort((a, b) => a.at - b.at).slice(0, 60);
}
