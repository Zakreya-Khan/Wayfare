import { pointsFor, scheduleCards } from "./travel";
import React, { useEffect, useRef, useState } from "react";
import { dateOf, dateText, uid, type Trip, venue, type Venue } from "./domain";
import { addVenue, urlFor } from "./io";
import { Field, Form } from "./panels";
import L from "leaflet";
export function Reuse({ c }: any) {
  const trips: Trip[] = c.db.trips;
  const [from, select] = useState(0),
    [day, pick] = useState(0);
  const t = trips[from],
    d = t.days[day],
    stops = d.stops.filter((s) => !s.booking);
  const packing = t.todos.filter((x) => x.list === "Packing");
  return (
    <div className="stack">
      <label className="field">
        Copy from
        <select
          value={from}
          onChange={(e) => {
            select(+e.target.value);
            pick(0);
          }}
        >
          {trips.map((t, i) => (
            <option key={t.id} value={i}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Source day
        <select value={day} onChange={(e) => pick(+e.target.value)}>
          {t.days.map((d, i) => (
            <option key={d.id} value={i}>
              Day {i + 1} · {d.title || dateText(dateOf(t, i))}
            </option>
          ))}
        </select>
      </label>
      <small>
        Copy places, transport modes and durations. Notes, tickets, bookings,
        prices and visited flags stay in the original. Review the route after
        copying.
      </small>
      {stops.length ? (
        <Form
          key={d.id}
          cta="Append selected stops"
          submit={(f: FormData) => {
            const chosen = stops.filter((s) => f.has(s.id));
            if (!chosen.length) throw Error("Choose at least one stop.");
            c.edit((a: Trip) => {
              for (const s of chosen) {
                const { name, kind, lat, lng, address, zone, opens, closes } =
                  venue(t, s);
                const p = addVenue(a, {
                  name,
                  kind,
                  lat,
                  lng,
                  address,
                  zone,
                  opens,
                  closes,
                  id: uid(),
                });
                a.days[+f.get("target")!].stops.push({
                  id: uid(),
                  place: p.id,
                  mins: s.mins,
                  start: f.has("times") ? s.start : "",
                  locked: f.has("times") && s.locked,
                  mode: s.mode,
                  note: "",
                });
              }
            });
            c.goDay(+f.get("target")!);
          }}
        >
          {stops.map((s) => (
            <label key={s.id} className="check">
              <input type="checkbox" name={s.id} defaultChecked />
              {venue(t, s).name} · {s.mins} min
            </label>
          ))}
          <label className="check">
            <input type="checkbox" name="times" />
            Keep start times and locks
          </label>
          <Field
            name="target"
            label={"Append to " + c.t.name}
            value={c.day}
            options={c.t.days.map((d: any, i: number) => [
              i,
              "Day " + (i + 1) + " · " + d.title,
            ])}
          />
        </Form>
      ) : (
        <p>No independent stops on this day.</p>
      )}
      {packing.length > 0 && (
        <button
          className="secondary"
          onClick={() =>
            c.edit((a: Trip) => {
              for (let v of packing)
                if (
                  !a.todos.some(
                    (x) => x.name === v.name && x.list === "Packing",
                  )
                )
                  a.todos.push({
                    id: uid(),
                    name: v.name,
                    list: "Packing",
                    done: false,
                  });
            })
          }
        >
          Reuse packing list · {packing.length} items
        </button>
      )}
    </div>
  );
}

export function Journeys({ c }: any) {
  const trips: Trip[] = c.db.trips;
  const [tiles, enable] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const points = trips
    .filter((t) => !t.sample)
    .flatMap((t) =>
      t.days.flatMap((d, i) =>
        d.stops
          .filter((s) => s.visited)
          .map((s) => ({ trip: t.name, day: dateOf(t, i), p: venue(t, s) })),
      ),
    );
  const mapped = points.filter((x) => x.p.lat != null);
  useEffect(() => {
    if (!holder.current || !mapped.length) return;
    const map = L.map(holder.current, { scrollWheelZoom: false });
    if (tiles)
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
    const coords = mapped.map(({ p }) => [p.lat!, p.lng!] as L.LatLngTuple);
    coords.forEach((pt, i) => {
      let title = document.createElement("span");
      title.textContent = mapped[i].p.name;
      L.circleMarker(pt, { radius: 8, color: "#b94225", fillOpacity: 0.85 })
        .addTo(map)
        .bindPopup(title);
    });
    map.fitBounds(coords, { padding: [28, 28], maxZoom: 12 });
    return () => {
      map.remove();
    };
  }, [tiles]);
  return (
    <div className="stack">
      <h3>
        {points.length} visited stops ·{" "}
        {new Set(points.map((x) => x.trip)).size} trips
      </h3>
      <small>
        Only visits marked complete in your local trips are counted. Example
        trips are excluded. {mapped.length} visits have map pins.
      </small>
      {mapped.length > 0 && (
        <>
          <div
            ref={holder}
            style={{ height: 260, background: "#dbe6e9", borderRadius: 14 }}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={tiles}
              onChange={(e) => enable(e.target.checked)}
            />
            Load online map tiles from OpenStreetMap
          </label>
        </>
      )}
      {points.map((x, i) => (
        <div className="story" key={i}>
          <b>{x.p.name}</b>
          <small>
            {x.trip} · {dateText(x.day)}
          </small>
        </div>
      ))}
    </div>
  );
}

export function Directions({ c }: any) {
  const [mode, set] = useState("driving");
  const places: Venue[] = c.rows.map((r: any) => r.p);
  const mapped = places.filter((p) => p.lat != null);
  const bookingPins = scheduleCards(c.t, c.day).flatMap(pointsFor);
  const point = (v: Venue) => v.lat + "," + v.lng;
  const batches = mapped.flatMap((_, i) =>
    i % 4 === 0 && i < mapped.length - 1 ? [mapped.slice(i, i + 5)] : [],
  );
  return (
    <div className="stack">
      <h3>
        Day {c.day + 1} · {mapped.length} mapped visits
      </h3>
      <small>
        Only map pins on planned stops are included in the ordered route. Check
        missing pins before leaving. Opening directions shares the chosen
        coordinates with the service.
      </small>
      <select
        aria-label="Travel mode"
        value={mode}
        onChange={(e) => set(e.target.value)}
      >
        {["driving", "walking", "bicycling"].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      {batches.map((group, i) => (
        <a
          key={i}
          className="secondary"
          target="_blank"
          rel="noreferrer"
          href={
            "https://www.google.com/maps/dir/?" +
            new URLSearchParams({
              api: "1",
              origin: point(group[0]),
              destination: point(group.at(-1)!),
              travelmode: mode,
              ...(group.length > 2
                ? { waypoints: group.slice(1, -1).map(point).join("|") }
                : {}),
            })
          }
        >
          Google Maps · {group[0].name} → {group.at(-1)!.name} ↗
        </a>
      ))}
      {!!bookingPins.length && <h3>Reservation directions</h3>}
      {bookingPins.map((p) => (
        <a
          key={p.id}
          className="text"
          target="_blank"
          rel="noreferrer"
          href={urlFor(p)}
        >
          {p.name} ↗
        </a>
      ))}
      {places.map((p, i) => (
        <div className="story" key={i}>
          <b>
            {i + 1}. {p.name}
          </b>
          {p.lat == null ? (
            <small>No pin</small>
          ) : (
            <div className="row">
              <a target="_blank" rel="noreferrer" href={urlFor(p, false)}>
                Google Maps
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={"https://maps.apple.com/?daddr=" + point(p)}
              >
                Apple Maps
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.waze.com/ul?ll=" + point(p) + "&navigate=yes"
                }
              >
                Waze
              </a>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
