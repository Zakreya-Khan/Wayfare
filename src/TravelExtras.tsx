import { isPhone } from "./local";
import React, { useState } from "react";
import { DateTime as DT } from "luxon";
import { MapPin, CalendarPlus, ChevronRight } from "lucide-react";
import { type Trip, type Venue, uid, dateOf, dateText } from "./domain";
import { search, download, zoneList } from "./io";
import { Form, Field } from "./panels";
import {
  applyStatus,
  local,
  flightFields,
  webURL,
  releaseCalendar,
} from "./travel";
import { service } from "./TravelUI";

export function LocateBooking({ b, c }: any) {
  const [q, setQ] = useState(b.address || b.location || b.name),
    [busy, setBusy] = useState(false),
    [msg, say] = useState(""),
    [matches, set] = useState<Venue[]>([]);
  const pin = (p?: Venue) =>
    c.edit(
      (t: Trip) => {
        let a = t.bookings.find((v) => v.id === b.id);
        if (!p) delete a.point;
        else a.point = [p.lat, p.lng];
      },
      p ? "Reservation pinned" : "Pin removed",
    );
  return (
    <details className="options">
      <summary>{b.point ? "Change map pin" : "Pin reservation on map"}</summary>
      <div className="stack">
        <small>
          Check the address before searching. Photon receives this text and the
          trip center.
        </small>
        <input
          aria-label="Place to pin"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            set([]);
          }}
        />
        <button
          className="soft"
          disabled={!q.trim() || busy}
          onClick={async () => {
            setBusy(true);
            say("");
            try {
              let list = await search(q, c.t.home);
              set(list);
              if (!list.length) say("No results. Try the street and city.");
            } catch (e: any) {
              say(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Searching…" : "Search map"}
        </button>
        {msg && <small>{msg}</small>}
        {matches.map((p) => (
          <button className="item" key={p.id} onClick={() => pin(p)}>
            <MapPin />
            <span className="grow">
              {p.name}
              <small>{p.address}</small>
            </span>
            Use pin
          </button>
        ))}
        {b.point && (
          <button className="text" onClick={() => pin()}>
            Remove pin
          </button>
        )}
      </div>
    </details>
  );
}
export function ManualStatus({ b, c }: any) {
  return (
    <details className="options">
      <summary>Record an airline update</summary>
      <Form
        cta="Save airline update"
        submit={(f: FormData) => {
          const get = (key: string) => String(f.get(key) || "").trim();
          let v: any = {
            state: get("state"),
            gate: get("gate"),
            terminal: get("terminal"),
            arrivalTerminal: get("arrivalTerminal"),
            arrivalGate: get("arrivalGate"),
            checked: new Date().toISOString(),
            source: "Manual report",
          };
          for (let k of ["departure", "arrival"])
            if (get(k)) {
              let time = DT.fromISO(get(k), {
                zone: k === "departure" ? b.zone : b.destinationZone || b.zone,
              });
              if (
                !time.isValid ||
                time.toFormat("yyyy-MM-dd'T'HH:mm") !== get(k)
              )
                throw Error("Check the airport local time.");
              v[k] = time.toISO();
            }
          if (
            v.arrival &&
            +DT.fromISO(v.arrival) <=
              +(v.departure ? DT.fromISO(v.departure) : local(b))
          )
            throw Error("Check the arrival date and time.");
          c.edit(
            (t: Trip) =>
              applyStatus(
                t.bookings.find((x) => x.id === b.id),
                v,
              ),
            "Report saved. Original booking preserved.",
          );
        }}
      >
        <small>
          Enter the latest report in airport local times. Each update replaces
          the previous report. Leave unavailable details blank.
        </small>
        <Field
          name="state"
          label="Flight status"
          options={[
            "Scheduled",
            "Delayed",
            "Boarding",
            "Departed",
            "Diverted",
            "Cancelled",
            "Landed",
          ]}
        />
        {["departure", "arrival"].map((x, i) => (
          <React.Fragment key={x}>
            <Field
              type="datetime-local"
              name={x}
              label={
                (i ? "Arrival · " : "Departure · ") +
                (i ? b.destinationZone || b.zone : b.zone)
              }
            />
            <div className="fields">
              <Field
                name={i ? "arrivalTerminal" : "terminal"}
                label="Terminal"
              />
              <Field name={i ? "arrivalGate" : "gate"} label="Gate" />
            </div>
          </React.Fragment>
        ))}
      </Form>
    </details>
  );
}
export function Fleet({ c }: any) {
  const [busy, set] = useState(false),
    [msg, say] = useState("");
  const flights = c.t.bookings.filter(
    (b: any) =>
      b.type === "Flight" && b.number && b.date && b.origin && b.destination,
  );
  if (!flights.length) return null;
  return (
    <details className="options">
      <summary>Check flight updates · {flights.length}</summary>
      <div className="stack">
        <small>
          Check up to 12 flights at once with Aviationstack. Each lookup uses a
          provider request. Only the number, date and airport pair are sent.
        </small>
        <button
          className="secondary"
          disabled={busy}
          onClick={async () => {
            set(true);
            say("");
            try {
              if (!(await service("capabilities")).status)
                throw Error(
                  "Live provider not connected. Open any flight to check FlightStats or record an airline update.",
                );
              const batch = flights
                .slice()
                .sort(
                  (a: any, b: any) =>
                    Math.abs(+local(a) - Date.now()) -
                    Math.abs(+local(b) - Date.now()),
                )
                .slice(0, 12);
              let changes = new Map();
              for (const b of batch) {
                try {
                  changes.set(b.id, await service("status", flightFields(b)));
                } catch {}
              }
              if (!changes.size)
                throw Error(
                  "No exact reports available. Check each flight with the operating airline.",
                );
              c.edit(
                (t: Trip) => {
                  for (const b of t.bookings)
                    if (changes.has(b.id)) applyStatus(b, changes.get(b.id));
                },
                changes.size +
                  " of " +
                  batch.length +
                  " reports refreshed. Check missing flights with the airline.",
              );
            } catch (e: any) {
              say(e.message);
            } finally {
              set(false);
            }
          }}
        >
          {busy ? "Checking…" : "Refresh upcoming flights"}
        </button>
        {msg && <p className="info">{msg}</p>}
      </div>
    </details>
  );
}
export function Reminders({ c }: any) {
  const t: Trip = c.t;
  return (
    <div className="stack">
      <p>
        Track ticket releases, online check-in and cancellation deadlines. Save
        an alert to your calendar for reminders when Wayfare is closed.
      </p>
      {isPhone && (
        <button className="secondary" onClick={() => c.show("offline")}>
          Manage iPhone alerts
        </button>
      )}
      {(t.reminders || [])
        .slice()
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        .map((x) => (
          <div className="story" key={x.id}>
            <b>{x.title}</b>
            <small>
              {DT.fromISO(x.at)
                .setZone(x.zone)
                .toFormat("EEE, MMM d, yyyy · h:mm a")}{" "}
              · {x.zone}
            </small>
            {Date.parse(x.at) <= Date.now() && (
              <strong>Time has passed · check with supplier</strong>
            )}
            {webURL(x.url) && (
              <a target="_blank" rel="noreferrer" href={x.url}>
                Check with supplier ↗
              </a>
            )}
            <button
              className="secondary"
              onClick={() =>
                download(releaseCalendar(x), "Reminder.ics", "text/calendar")
              }
            >
              <CalendarPlus />
              Save calendar alert
            </button>
            <button
              className="text"
              onClick={() =>
                c.edit(
                  (a: Trip) =>
                    (a.reminders = a.reminders!.filter((i) => i.id !== x.id)),
                )
              }
            >
              Remove reminder
            </button>
          </div>
        ))}
      <h3>New reminder</h3>
      <Form
        cta="Add reminder"
        submit={(f: FormData) => {
          const get = (k: string) => String(f.get(k) || "").trim(),
            zone = get("zone"),
            url = get("url"),
            d = DT.fromISO(get("at"), { zone });
          if (!d.isValid || d.toFormat("yyyy-MM-dd'T'HH:mm") !== get("at"))
            throw Error("Check date, time and time zone.");
          if (d.getPossibleOffsets().length > 1)
            throw Error(
              "This time occurs twice. Use the equivalent time in UTC.",
            );
          if (url && !webURL(url)) throw Error("Use an HTTPS link");
          c.edit((a: Trip) =>
            (a.reminders ??= []).push({
              id: uid(),
              title: get("title"),
              at: d.toUTC().toISO(),
              zone,
              url,
              minutes: +get("minutes"),
            }),
          );
        }}
      >
        <Field
          label="Name"
          name="title"
          placeholder="Museum tickets on sale"
          required
        />
        <Field
          label="Local release or deadline"
          name="at"
          type="datetime-local"
          required
        />
        <Field
          label="Venue time zone"
          name="zone"
          options={zoneList}
          value={t.zone}
        />
        <Field
          label="Calendar alert"
          options={[
            [0, "At release"],
            [10, "10 minutes before"],
            [60, "One hour before"],
            [1440, "One day before"],
          ]}
          value={10}
          name="minutes"
        />
        <Field type="url" label="Supplier link" name="url" />
      </Form>
    </div>
  );
}

export function Connections() {
  const [config, show] = useState<any>(),
    [message, say] = useState("Checking this Wayfare server…");
  React.useEffect(() => {
    service("capabilities")
      .then(show)
      .catch((e) => say(e.message));
  }, []);
  if (!config) return <p>{message}</p>;
  return (
    <div className="stack">
      <p>
        Configuration on this server. Availability depends on provider coverage
        and your plan. This screen makes no paid requests.
      </p>
      {[
        [
          "status",
          "Flight reports",
          "Aviationstack",
          "WAYFARE_AVIATIONSTACK_KEY",
          "FlightStats or manual updates",
        ],
        [
          "pricing",
          "Flight & hotel searches",
          "SerpApi",
          "WAYFARE_SERPAPI_KEY",
          "Google Travel or manual quotes",
        ],
        [
          "gmailClient",
          "Gmail import",
          "Google OAuth",
          "WAYFARE_GOOGLE_CLIENT_ID",
          "Email files or paste",
        ],
        [
          "assistant",
          "AI questions",
          "Anthropic",
          "WAYFARE_ANTHROPIC_KEY",
          "Local conflict checks",
        ],
        [
          "ocr",
          "Receipt scanning",
          "Swift Vision",
          "Mac with Swift",
          "Paste text",
        ],
      ].map(([key, title, name, variable, fallback]) => (
        <div className="story" key={key}>
          <div className="row">
            <b>{title}</b>
            <span className="tag">{config[key] ? "Configured" : "Off"}</span>
          </div>
          <small>
            {name} · {variable}
          </small>
          <p>{fallback}</p>
        </div>
      ))}
      <p>
        Use the local server configuration file described in the README. Never
        paste secrets in trip notes.
      </p>
    </div>
  );
}
