import React, { useState } from "react";
import { DateTime as DT } from "luxon";
import { dateOf, dateText, uid, type Venue, type Trip } from "./domain";
import { pointsFor, scheduleCards } from "./travel";
import { addVenue, search } from "./io";
import { Bookmark, MapPin } from "lucide-react";
export function Discover({ c }: any) {
  const t: Trip = c.t;
  const known: Venue[] = [
    ...c.rows.map((r: any) => r.p),
    ...scheduleCards(t, c.day).flatMap(pointsFor),
    ...t.places,
  ].filter((p) => p.lat != null);
  const home = t.home
    ? {
        name: t.destination,
        lat: t.home[0],
        lng: t.home[1],
        id: "center",
        address: "",
        kind: "Place",
      }
    : known[0];
  const [place, use] = useState<Venue>(home),
    [q, type] = useState(t.destination),
    [choices, show] = useState<Venue[]>([]),
    [places, set] = useState<any[]>([]),
    [msg, say] = useState(""),
    [busy, mark] = useState(false),
    [range, choose] = useState(2500),
    [day, change] = useState(dateOf(t, c.day) || DT.now().toISODate()),
    [comparisons, save] = useState<any[]>([]),
    [unit, units] = useState("°C");
  const run = async (fn: () => Promise<void>) => {
    mark(true);
    say("");
    try {
      await fn();
    } catch (e: any) {
      say(
        e.message === "Failed to fetch"
          ? "Service offline. Try later or use saved places."
          : e.message,
      );
    } finally {
      mark(false);
    }
  };
  function select(p: Venue) {
    use(p);
    type(p.name);
    show([]);
    set([]);
    say("");
  }
  async function nearby() {
    set([]);
    const params = new URLSearchParams({
      action: "query",
      list: "geosearch",
      format: "json",
      origin: "*",
      gscoord: place.lat!.toFixed(3) + "|" + place.lng!.toFixed(3),
      gsradius: String(range),
      gslimit: "20",
    });
    const response = await fetch(
      "https://en.wikipedia.org/w/api.php?" + params,
      { signal: AbortSignal.timeout(10000) },
    );
    if (!response.ok) throw Error("Wikipedia nearby is unavailable.");
    const data = (await response.json()).query?.geosearch || [];
    set(
      data.map((x: any) => ({
        id: "wiki-" + x.pageid,
        name: x.title,
        kind: "Place",
        lat: x.lat,
        lng: x.lon,
        address: "",
        url: "https://en.wikipedia.org/?curid=" + x.pageid,
        source: "Wikipedia",
        meters: x.dist,
      })),
    );
    if (!data.length) say("No nearby articles. Try a wider radius.");
  }
  async function history() {
    const selected = DT.fromISO(day);
    if (!selected.isValid) throw Error("Choose a date.");
    let start = selected.set({ year: DT.now().year - 1 });
    if (start.plus({ days: 14 }) > DT.now()) start = start.minus({ years: 1 });
    const params = new URLSearchParams({
      latitude: place.lat!.toFixed(2),
      longitude: place.lng!.toFixed(2),
      start_date: start.toISODate()!,
      end_date: start.plus({ days: 6 }).toISODate()!,
      daily:
        "temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset",
      timezone: "auto",
    });
    const response = await fetch(
      "https://archive-api.open-meteo.com/v1/archive?" + params,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw Error("Weather history unavailable.");
    const data = (await response.json()).daily;
    const mean = (values: number[]) => {
      if (values?.length !== 7 || !values.every(Number.isFinite))
        throw Error("Incomplete historical data.");
      return values.reduce((a, b) => a + b, 0) / 7;
    };
    const point = {
      id: uid(),
      title: place.name,
      from: start.toISODate(),
      to: start.plus({ days: 6 }).toISODate(),
      high: mean(data.temperature_2m_max),
      low: mean(data.temperature_2m_min),
      rain: mean(data.precipitation_sum) * 7,
      sunrise: data.sunrise[0]?.slice(11),
      sunset: data.sunset[0]?.slice(11),
    };
    save((v) => [point, ...v].slice(0, 4));
  }
  const format = (x: number) =>
    Math.round(unit === "°C" ? x : x * 1.8 + 32) + unit;
  return (
    <div className="stack">
      <p>
        Pick a map center or find a new destination. Each search sends the
        entered text to Photon or rounded coordinates to the selected service.
      </p>
      <div className="row">
        <input
          className="grow"
          aria-label="City or place"
          value={q}
          onChange={(e) => type(e.target.value)}
        />
        <button
          className="secondary"
          disabled={!q.trim() || busy}
          onClick={() =>
            run(async () => {
              let result = await search(q);
              show(result);
              if (!result.length) say("No matches found.");
            })
          }
        >
          Find
        </button>
      </div>
      {choices.map((p) => (
        <button
          className="linebtn"
          key={p.id}
          disabled={busy}
          onClick={() => select(p)}
        >
          <MapPin />
          <span>
            {p.name}
            <small>{p.address}</small>
          </span>
        </button>
      ))}
      {known.length > 0 && (
        <select
          aria-label="Choose from trip"
          value=""
          disabled={busy}
          onChange={(e) => select(known[+e.target.value])}
        >
          <option value="" disabled>
            Choose a trip pin
          </option>
          {known.map((p, i) => (
            <option key={i} value={i}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {msg && <p className="info">{msg}</p>}
      {busy && <small>Looking up results…</small>}
      {place && (
        <>
          <h3>Near {place.name}</h3>
          <div className="fields">
            <select
              aria-label="Distance"
              value={range}
              disabled={busy}
              onChange={(e) => {
                choose(+e.target.value);
                set([]);
              }}
            >
              {[500, 1000, 2500, 5000, 10000].map((k) => (
                <option key={k} value={k}>
                  {k / 1000} km
                </option>
              ))}
            </select>
            <button
              className="soft"
              disabled={busy}
              onClick={() => run(nearby)}
            >
              Find nearby
            </button>
          </div>
          <small>
            Nearby Wikipedia articles by straight-line distance. Check public
            access and hours before visiting.
          </small>
          {places.map(({ meters, ...p }) => (
            <div className="story" key={p.id}>
              <b>{p.name}</b>
              <a className="text" target="_blank" rel="noreferrer" href={p.url}>
                Wikipedia ↗ · {Math.round(meters)} m away
              </a>
              <div className="fields">
                <button className="soft" onClick={() => c.add(p)}>
                  Plan a visit
                </button>
                <button
                  className="secondary"
                  onClick={() => c.show("visit", { p, save: true, add: true })}
                >
                  <Bookmark />
                  Save
                </button>
              </div>
            </div>
          ))}
          <h3>Compare weeks</h3>
          <small>
            Choose a month and day. Open-Meteo shows a recent past week starting
            on that date. These are historical conditions. Future weather can
            differ.
          </small>
          <div className="fields">
            <input
              aria-label="Week starting"
              type="date"
              disabled={busy}
              value={day}
              onChange={(e) => change(e.target.value)}
            />
            <button
              className="secondary"
              disabled={busy}
              onClick={() => run(history)}
            >
              Add week
            </button>
          </div>
        </>
      )}
      {comparisons.length > 0 && (
        <button
          className="text"
          onClick={() => units(unit === "°C" ? "°F" : "°C")}
        >
          Switch to {unit === "°C" ? "°F" : "°C"}
        </button>
      )}
      {comparisons.map((x) => (
        <div className="story" key={x.id}>
          <b>
            {x.title} · {dateText(x.from, "MMM d")} – {dateText(x.to)}
          </b>
          <p>
            Average low {format(x.low)} · high {format(x.high)}
            <br />
            {x.rain.toFixed(1)} mm precipitation · 7 days
          </p>
          <small>
            First day sunrise {x.sunrise} · sunset {x.sunset}
          </small>
          <button
            className="text"
            onClick={() => save(comparisons.filter((a) => a.id !== x.id))}
          >
            Remove
          </button>
        </div>
      ))}
      <small>
        Data from{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{" "}
        and{" "}
        <a href="https://en.wikipedia.org/" target="_blank" rel="noreferrer">
          Wikipedia
        </a>
        .
      </small>
    </div>
  );
}
