import { normalizeFlight } from "./flight.mjs";
import { isApple, isPhone, isPersonal, host } from "./local";
import { LocateBooking, ManualStatus, Fleet } from "./TravelExtras";
import React, { useEffect, useState } from "react";
import {
  Plane,
  TrainFront,
  Hotel,
  Car,
  Calendar,
  ChevronRight,
  Clock,
  AlertTriangle,
  ReceiptText,
  Plus,
  RefreshCw,
  ArrowRight,
  NotebookText,
  Search,
  Globe,
  Ticket,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { DateTime as DT } from "luxon";
import {
  dateOf,
  dateText,
  minute,
  clock,
  span,
  money,
  uid,
  ledger,
  type Trip,
} from "./domain";
import {
  netDrop,
  stale,
  applyStatus,
  dayTime,
  air,
  local,
  length,
  instant,
  when,
  phase,
  route,
  scheduleCards,
  issues,
  checklist,
  flightFields,
  flightLink,
  acceptStatus,
  offerTotal,
  compareQuotes,
  parseEmail,
  webURL,
} from "./travel";
import { currencyList, zoneList, urlFor } from "./io";
import { Files, Field, Form } from "./panels";
import { get } from "./local";
const icons: any = { Flight: Plane, Train: TrainFront, Stay: Hotel, Car: Car };
const fmt = (tm: string) => (tm ? clock(minute(tm)) : "—");
const cash = (t: Trip, b: any) =>
  t.costs
    .filter((e) => e.booking === (b.includedWith || b.id))
    .reduce((a, e) => a + e.rate * e.amount, 0);
export async function service(method: string, args: any = {}) {
  if (isApple && method === "scan")
    return { text: await host("scan", { value: args.base64 }) };
  if (isApple && method === "capabilities")
    return { ocr: true, status: isPhone && (await host("nearby")).flight };
  if (isPhone && method === "status") {
    if (!(await host("nearby")).flight)
      throw Error(
        "Connect Aviationstack under Offline → Flight updates, or check the airline directly.",
      );
    if (!args.origin || !args.destination || !args.number || !args.date)
      throw Error("Add a flight number, date and airports.");
    const data = JSON.parse(await host("status", args));
    if (data.error)
      throw Error(
        "Provider unavailable. Check your Aviationstack plan or key.",
      );
    return normalizeFlight(data, args);
  }
  if (!/^https?:$/.test(location.protocol))
    throw Error(
      "This connection needs the optional local server. Use manual entry or an external lookup.",
    );
  const r = await fetch("/api/" + method, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Wayfare": "1" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(35000),
  });
  const data = await r.json().catch(() => ({ error: "Service not connected" }));
  if (!r.ok || data.error)
    throw Error(data.error || "No response from provider.");
  return data;
}
export function BookingRow({ c, b, day = false }: any) {
  const { t, show } = c,
    date = dateOf(t, c.day),
    I = icons[b.type] || Calendar,
    cost = cash(t, b);
  const stamp = day
    ? phase(b, date)
    : dateText(b.date, "MMM d") +
      (b.end && b.end !== b.date ? " – " + dateText(b.end, "MMM d") : "");
  const flight = b.type === "Flight" && b.origin && b.destination;
  const times = dayTime(b, day ? date : "");
  const report = b.flightState;
  const fresh = report && !stale(report);

  const side = (code: string, tm: string, arr = false) => (
    <div className={"iata" + (arr ? " alignR" : "")}>
      <strong>{code}</strong>
      <span>{fmt(tm)}</span>
      <small>{air(code)?.[0] || ""}</small>
    </div>
  );
  return (
    <button
      type="button"
      className={"ticket " + (flight ? "boarding" : "")}
      onClick={() => show("reservation", { x: b })}
    >
      <div className="row">
        <span className="tname">
          <I />
          {b.name}
        </span>
        <span className="tag">{stamp}</span>
      </div>
      {flight ? (
        <div className="airline">
          {side(b.origin, b.time)}
          <div className="airpath">
            <small>
              {b.finish && length(b) > 0 ? span(length(b)) : "Flight"}
            </small>
            <div>
              <Plane />
            </div>
            <small>
              {b.end && b.date !== b.end
                ? dateText(b.date, "MMM d") + " → " + dateText(b.end, "MMM d")
                : "Local times"}
            </small>
          </div>
          {side(b.destination, b.finish, true)}
        </div>
      ) : (
        <>
          {times && <b>{times}</b>}
          <small>{route(b)}</small>
        </>
      )}
      {fresh && (
        <small>
          {report.source} · {report.state} ·{" "}
          {instant(b).toFormat("MMM d, h:mm a")} →{" "}
          {instant(b, true).toFormat("MMM d, h:mm a")}
          {report.gate ? " · Gate " + report.gate : ""}
        </small>
      )}
      <div className="row tfoot">
        <small>
          {stale(report)
            ? "Outdated report · check again"
            : flight
              ? "Booked schedule"
              : b.type}
          {b.files.length
            ? " · " +
              b.files.length +
              " file" +
              (b.files.length === 1 ? "" : "s")
            : ""}
          {!day && b.ref ? " · " + b.ref : ""}
          {b.award ? " · " + b.award.split(" · ")[0] : ""}
        </small>
        <span>
          {b.includedWith
            ? "Included"
            : cost
              ? money(cost, t.currency)
              : b.receiptAmount
                ? money(b.receiptAmount, b.receiptCurrency) + " · review"
                : ""}
          <ChevronRight />
        </span>
      </div>
    </button>
  );
}
export function WarningList({ c, only = false }: any) {
  const warnings = issues(c.t).filter(
    (x) => !only || x.date === dateOf(c.t, c.day),
  );
  if (!warnings.length) return null;
  return (
    <div className="riskList">
      {warnings.map((w, i) => (
        <button
          key={i}
          className="warning"
          onClick={() =>
            w.b
              ? c.show("reservation", { x: w.b })
              : c.show("prices", { date: w.date, type: "Stay" })
          }
        >
          <AlertTriangle />
          <span>
            <b>{dateText(w.date, "MMM d")}</b> · {w.text}
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
export function Daily({ c }: any) {
  const group = scheduleCards(c.t, c.day);
  return (
    <>
      <WarningList c={c} only />
      {!!group.length && (
        <div className="stack daybook">
          {group.map((b) => (
            <BookingRow key={b.id} b={b} c={c} day />
          ))}
        </div>
      )}
    </>
  );
}
export function Bookings({ c }: any) {
  const { t, show } = c,
    [tab, select] = useState("All"),
    [q, search] = useState("");
  const list = t.bookings
    .filter(
      (b: any) =>
        (tab === "All" || b.type === tab) &&
        [b.address, b.name, b.ref, b.number, b.origin, b.destination, b.note]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort(
      (a: any, b: any) =>
        a.date.localeCompare(b.date) ||
        (a.time || "").localeCompare(b.time || ""),
    );
  return (
    <>
      <div className="fields">
        <button className="secondary" onClick={() => show("inbox")}>
          <ReceiptText />
          Import receipt
        </button>
        <button className="secondary" onClick={() => show("prices")}>
          <Search />
          Compare prices
        </button>
      </div>
      {t.sourceName && (
        <div className="info">
          {t.sourceName} · {t.bookings.length} reservations · {t.files.length}{" "}
          files
          <br />
          Your email copies are plain text. Open the original for active links
          and boarding passes.
        </div>
      )}
      {!!t.bookings.length && (
        <>
          <div className="tabs scroll">
            {[
              "All",
              ...new Set<string>(t.bookings.map((b: any) => b.type)),
            ].map((k) => (
              <button
                className={tab === k ? "sel" : ""}
                key={k}
                onClick={() => select(k)}
              >
                {k}{" "}
                {
                  t.bookings.filter((b: any) => k === "All" || b.type === k)
                    .length
                }
              </button>
            ))}
          </div>
          <input
            aria-label="Filter reservations"
            placeholder="Search reservations or confirmation codes"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <WarningList c={c} />
          {(!isPersonal || isPhone) && <Fleet c={c} />}
          {list.map((b: any) => (
            <BookingRow key={b.id} b={b} c={c} />
          ))}
        </>
      )}
      {!list.length && (
        <p>No matching reservations. Add a booking or import a confirmation.</p>
      )}
    </>
  );
}
function FlightState({ c, b }: any) {
  const [msg, say] = useState(""),
    [busy, set] = useState(false),
    state = b.flightState;
  let refresh = async () => {
    set(true);
    try {
      let next = await service("status", flightFields(b));
      if (acceptStatus(state, next) === state)
        return say("No fresher update available.");
      c.edit((a: Trip) => {
        let j = a.bookings.find((x) => x.id === b.id);
        applyStatus(j, next);
      }, "Status updated. Booked times preserved.");
    } catch (e: any) {
      say(e.message);
    } finally {
      set(false);
    }
  };
  return (
    <div className="options stack">
      <div className="row">
        <h3>Flight status</h3>
        {(!isPersonal || isPhone) && (
          <button className="text" disabled={busy} onClick={refresh}>
            <RefreshCw />
            {busy ? "Checking…" : "Refresh"}
          </button>
        )}
      </div>
      {stale(state) && (
        <p className="warning">
          Report expired. Times below have reverted to the booking.
        </p>
      )}
      {state ? (
        <>
          <b>
            {state.state} · {state.source}
          </b>
          <div className="fields">
            {[false, true].map((end) => (
              <div key={String(end)}>
                <small>{end ? "Arrival" : "Departure"}</small>
                {instant(b, end).toFormat("MMM d · h:mm a")}
                <small>
                  Terminal{" "}
                  {(end ? state.arrivalTerminal : state.terminal) || "—"} · Gate{" "}
                  {(end ? state.arrivalGate : state.gate) || "—"}
                </small>
              </div>
            ))}
          </div>
          <small>
            Checked {new Date(state.checked).toLocaleString()}. Missing
            estimates use scheduled times. Confirm with the carrier.
          </small>
        </>
      ) : (
        <small>
          {isPersonal && !isPhone
            ? "Showing the saved schedule. Record an airline message below or check FlightStats online."
            : "Refresh sends the flight number, date and airport pair to the configured provider. No booking code is sent."}
        </small>
      )}
      {msg && <p className="warning">{msg}</p>}
      <a href={flightLink(b)} target="_blank" rel="noreferrer" className="text">
        Check on FlightStats <ArrowUpRight />
      </a>
      <ManualStatus c={c} b={b} />
      {b.previous?.map((s: string, i: number) => (
        <small key={i}>{s}</small>
      ))}
    </div>
  );
}
export function Reservation({ c }: any) {
  const {
      t,
      show,
      modal: { x: b },
    } = c,
    related = t.bookings.filter(
      (x: any) =>
        x.id !== b.id &&
        ((b.ref && x.ref === b.ref) ||
          x.includedWith === b.id ||
          x.id === b.includedWith),
    );
  const expenses = t.costs.filter(
    (x: any) => x.booking === (b.includedWith || b.id),
  );
  const flight = b.type === "Flight";
  return (
    <div className="stack">
      <h2>{b.name}</h2>
      {!!b.ref && (
        <div className="row info">
          <span>Confirmation</span>
          <b>{b.ref}</b>
        </div>
      )}
      {[false, true].map((end) => {
        if (end && !b.end) return null;
        let address = end ? b.arrivalAddress || b.address : b.address,
          code = end ? b.destination || b.returnCode : b.origin || b.pickupCode,
          airport = air(code),
          name = end ? b.arrivalLocation : b.location;
        return (
          <div key={String(end)} className="story">
            <small>
              {b.type === "Stay"
                ? end
                  ? "Check out"
                  : "Check in"
                : b.type === "Car"
                  ? end
                    ? "Return"
                    : "Pick up"
                  : end
                    ? "Arrival"
                    : "Departure"}
            </small>
            <b>
              {dateText(end ? b.end : b.date, "EEE, MMM d, yyyy")}{" "}
              {(end ? b.finish : b.time)
                ? " · " + fmt(end ? b.finish : b.time)
                : ""}
            </b>
            <small>
              {end ? b.destinationZone || b.zone || t.zone : b.zone || t.zone}
            </small>
            <strong>
              {airport ? code + " · " + airport[1] : name || address}
            </strong>
            {address && !flight && name && <p>{address}</p>}
            {(airport || address) && (
              <a
                className="text"
                target="_blank"
                rel="noreferrer"
                href={urlFor(
                  airport
                    ? ({
                        name: airport[1],
                        lat: airport[2],
                        lng: airport[3],
                      } as any)
                    : ({ name: b.name, address } as any),
                )}
              >
                Directions ↗
              </a>
            )}
          </div>
        );
      })}
      {flight && b.number && <FlightState c={c} b={b} />}
      {!flight && !b.pickupCode && <LocateBooking b={b} c={c} />}
      {t.days.map((_: any, i: number) => {
        const v = dateOf(t, i);
        return v && (b.date === v || b.end === v) ? (
          <button
            key={v}
            className="text"
            onClick={() => {
              c.close();
              c.goDay(i);
              c.go("Itinerary");
            }}
          >
            Go to day {i + 1} · {dateText(v, "MMM d")} <ChevronRight />
          </button>
        ) : null;
      })}

      {b.policy && <p className="info">{b.policy}</p>}
      {b.note && <p style={{ whiteSpace: "pre-line" }}>{b.note}</p>}
      {b.award && <b>{b.award}</b>}
      {expenses.map((e: any) => (
        <button
          className="item"
          key={e.id}
          onClick={() => show("expense", { x: e })}
        >
          <ReceiptText />
          <span className="grow">
            {e.label}
            <small>
              {b.includedWith
                ? "Shared reservation cost"
                : e.unverified
                  ? "Payment unverified"
                  : e.paid === e.amount
                    ? "Paid"
                    : "Partly paid or due"}
            </small>
          </span>
          {money(e.amount, e.currency)}
          <ChevronRight />
        </button>
      ))}
      <ReceiptCosts c={c} only={b.id} />
      {b.type !== "Train" && (
        <button className="secondary" onClick={() => show("prices", { x: b })}>
          Compare prices
        </button>
      )}
      <Files c={c} ids={b.files} />
      {related.map((a: any) => (
        <button
          key={a.id}
          className="text"
          onClick={() => show("reservation", { x: a })}
        >
          Linked · {a.name} <ArrowRight />
        </button>
      ))}
      {b.sourceText && (
        <details className="options">
          <summary>Original reservation entry</summary>
          <p style={{ whiteSpace: "pre-wrap" }}>{b.sourceText}</p>
        </details>
      )}
      <button className="primary" onClick={() => show("booking", { x: b })}>
        Edit reservation
      </button>
    </div>
  );
}
export function ReceiptCosts({ c, only }: any) {
  const { t, edit } = c,
    { unseen } = checklist(t);
  const awards = t.bookings.filter((b: any) => b.award);
  return (
    <>
      {!only && awards.length > 0 && (
        <details className="options">
          <summary>Points & miles used</summary>
          {awards.map((b: any) => (
            <p key={b.id}>
              {b.name} · {b.award}
            </p>
          ))}
        </details>
      )}
      {unseen
        .filter((b) => !only || b.id === only)
        .map((b) => (
          <div key={b.id} className="story">
            <small>Receipt only · excluded from total</small>
            <div className="row">
              <b>{b.name}</b>
              <strong>{money(b.receiptAmount, b.receiptCurrency)}</strong>
            </div>
            <p>
              {b.location} ·{" "}
              {b.receiptPaid ? "Paid per receipt" : "Payment unverified"}
            </p>
            <button
              className="soft"
              disabled={t.currency !== b.receiptCurrency}
              onClick={() =>
                edit((a: Trip) => {
                  const by = a.members[0].id;
                  if (!a.costs.some((x) => x.booking === b.id))
                    a.costs.push({
                      id: uid(),
                      label: b.name,
                      amount: b.receiptAmount,
                      currency: b.receiptCurrency,
                      rate: 1,
                      paid: b.receiptPaid ? b.receiptAmount : 0,
                      unverified: !b.receiptPaid,
                      category: b.type === "Stay" ? "Lodging" : "Flights",
                      booking: b.id,
                      by,
                      shares: { [by]: 1 },
                      date: b.date,
                      due: "",
                    });
                })
              }
            >
              Add once to budget
            </button>
          </div>
        ))}
    </>
  );
}
export function FlightInputs({ x, t }: any) {
  const [a, depart] = useState(x.origin || ""),
    [b, arrive] = useState(x.destination || "");
  return (
    <>
      <div className="fields">
        <Field label="Airline" name="carrier" value={x.carrier} />
        <Field
          label="Flight number"
          name="number"
          placeholder="AB 123"
          value={x.number}
        />
      </div>
      <div className="fields">
        {[
          [a, depart, "origin", "From"],
          [b, arrive, "destination", "To"],
        ].map(([v, fn, key, title]: any) => (
          <label className="field" key={key}>
            {title} · IATA
            <input
              name={key}
              list="iata"
              maxLength={3}
              value={v}
              onChange={(e) => fn(e.target.value.toUpperCase())}
              placeholder="Airport code"
            />
            <small>{air(v)?.[0] || "Select airport"}</small>
          </label>
        ))}
      </div>
      <div className="fields">
        <Field
          name="zone"
          key={"from" + a}
          label="Departure time zone"
          options={zoneList}
          value={
            zoneList.includes(air(a)?.[4] || "")
              ? air(a)?.[4]
              : x.zone || t.zone
          }
        />
        <Field
          key={"to" + b}
          name="destinationZone"
          label="Arrival time zone"
          options={zoneList}
          value={
            zoneList.includes(air(b)?.[4] || "")
              ? air(b)?.[4]
              : x.destinationZone || t.zone
          }
        />
      </div>
      <small>
        Enter local times for each airport. Check the suggested time zones.
      </small>
    </>
  );
}
export function PricePanel({ c }: any) {
  const { t, modal: m, edit } = c,
    b = m.x || {},
    [kind, pick] = useState(m.type || b.type || "Flight"),
    [quotes, results] = useState<any[]>([]),
    [msg, say] = useState(""),
    [busy, set] = useState(false),
    [draft, fill] = useState<any>({}),
    [count, party] = useState(1),
    [date, day] = useState(m.date || b.date || dateOf(t, c.day)),
    [end, until] = useState(b.end || ""),
    [a, from] = useState(b.origin || ""),
    [z, to] = useState(b.destination || ""),
    [q, text] = useState(b.name || t.destination);
  let all = t.offers || [],
    offers = all.filter((v: any) => !b.id || v.booking === b.id);
  const key = JSON.stringify([kind, a, z, q, date, end, count]);
  const current = React.useRef(key);
  current.current = key;
  useEffect(() => {
    results([]);
    fill({});
    say("");
  }, [key]);
  const search = async () => {
    set(true);
    say("");
    results([]);
    try {
      let r = await service("pricing", {
        kind,
        origin: a,
        destination: z,
        date,
        end,
        q,
        people: count,
        currency: t.currency,
      });
      if (current.current !== key) return;
      results(r.offers);
      if (!r.offers.length) say("No current quotes were returned.");
    } catch (e: any) {
      say(e.message);
    } finally {
      set(false);
    }
  };
  const flight = kind === "Flight";
  const query = (flight ? a + " → " + z : q).trim();
  const ranked = offers.filter(
    (x: any) =>
      x.kind === kind &&
      x.date === date &&
      x.end === (flight ? "" : end) &&
      x.currency === t.currency &&
      x.people === count &&
      x.query === query &&
      offerTotal(x) != null,
  );
  const leaders = ranked
    .filter(
      (x: any, i: number) =>
        ranked.findIndex((y: any) => y.terms === x.terms) === i,
    )
    .map((x: any) =>
      ranked
        .filter((v: any) => compareQuotes(x, v))
        .sort((l: any, r: any) => offerTotal(l)! - offerTotal(r)!),
    )
    .filter((v: any) => v.length > 1);
  let url =
    "https://www.google.com/travel/" +
    (flight ? "flights" : "search") +
    "?q=" +
    encodeURIComponent(
      (flight ? "One way flights " + a + " to " + z : kind + " " + q) +
        " " +
        date +
        (!flight ? " " + end : "") +
        " for " +
        count +
        " adults",
    );
  return (
    <div className="stack">
      <div className="tabs">
        {["Flight", "Stay", "Car", "Activity"].map((k) => (
          <button
            key={k}
            className={kind === k ? "sel" : ""}
            onClick={() => {
              pick(k);
              results([]);
              fill({});
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {flight ? (
        <div className="fields">
          <label className="field">
            From
            <input
              value={a}
              maxLength={3}
              onChange={(e) => from(e.target.value.toUpperCase())}
            />
          </label>
          <label className="field">
            To
            <input
              value={z}
              maxLength={3}
              onChange={(e) => to(e.target.value.toUpperCase())}
            />
          </label>
        </div>
      ) : (
        <input
          placeholder="Destination or property"
          value={q}
          onChange={(e) => text(e.target.value)}
        />
      )}
      <div className="fields">
        <label className="field">
          Start
          <input
            type="date"
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        {!flight && (
          <label className="field">
            End
            <input
              type="date"
              value={end}
              onChange={(e) => until(e.target.value)}
            />
          </label>
        )}
        <label className="field">
          Adults
          <input
            type="number"
            min={1}
            max={9}
            value={count}
            onChange={(e) => party(+e.target.value)}
          />
        </label>
      </div>
      <a className="text" target="_blank" rel="noreferrer" href={url}>
        Search Google Travel ↗
      </a>
      {!isPersonal && ["Flight", "Stay"].includes(kind) && (
        <>
          <button className="secondary" disabled={busy} onClick={search}>
            <RefreshCw />
            {busy ? "Checking…" : "Get provider quotes"}
          </button>
          <small>
            Uses the server’s SerpApi connection for the route or property,
            dates, currency and adult count. Review all fees before booking.
          </small>
        </>
      )}
      {msg && <p className="info">{msg}</p>}
      {quotes.map((r, i) => (
        <button key={i} className="item" onClick={() => fill(r)}>
          {r.title} · {money(r.amount, t.currency)} <Plus />
        </button>
      ))}
      {b.id && (
        <div className="info">
          <b>Current reservation · {b.name}</b>
          <br />
          {b.includedWith
            ? "Included in another booking"
            : cash(t, b)
              ? money(cash(t, b), t.currency) + " recorded"
              : b.receiptAmount
                ? money(b.receiptAmount, b.receiptCurrency) + " on receipt"
                : "Price unavailable"}
          {b.award ? " + " + b.award : ""}
          <small>
            Confirm the party size, taxes, points and fare conditions before
            comparing. Paid amounts remain in Budget.
          </small>
        </div>
      )}
      <h3>{draft.title ? "Review quote" : "Save a quote"}</h3>
      <Form
        key={key + JSON.stringify(draft)}
        cta="Save price"
        submit={(f: FormData) => {
          const field = (k: string) => String(f.get(k) || "").trim();
          if (
            !date ||
            (!flight && end && end < date) ||
            (kind === "Stay" && (!end || end <= date))
          )
            throw Error("Check the dates for this quote.");
          if (
            flight
              ? !/^[A-Z]{3}$/.test(a) || !/^[A-Z]{3}$/.test(z) || a === z
              : !query
          )
            throw Error("Enter the route or destination.");
          if (!(Number.isInteger(count) && count >= 1 && count <= 9))
            throw Error("Set an adult count between 1 and 9");
          if (field("url") && !webURL(field("url")))
            throw Error("Use a secure HTTPS link");
          edit((t: Trip) => {
            (t.offers ??= []).unshift({
              id: uid(),
              title: field("title"),
              kind,
              query,
              penalty: field("penalty") ? +field("penalty") : undefined,
              booking: b.type === kind ? b.id : undefined,
              amount: +field("amount"),
              extras: field("extras") ? +field("extras") : undefined,
              people: count,
              currency: t.currency,
              terms: field("terms"),
              date,
              end: flight ? "" : end,
              checked: new Date().toISOString(),
              link: field("url"),
              target: field("target") ? +field("target") : undefined,
            });
          });
        }}
      >
        <Field
          name="title"
          required
          label="Offer or supplier"
          value={draft.title || b.name}
        />
        <div className="fields">
          <Field
            type="number"
            name="amount"
            label={"Party price · " + t.currency}
            min={0}
            step="any"
            required
            value={draft.amount}
          />
          <Field
            type="number"
            name="extras"
            label="Fees & transfers"
            min={0}
            step="any"
            placeholder="Unknown"
          />
        </div>
        <Field
          name="terms"
          label="Route, room, bags & refund terms"
          value={draft.terms || ""}
          placeholder={
            flight
              ? "Cabin, bags and refund policy"
              : "Room, meals and refund policy"
          }
          required
          hint="Use matching terms to compare offers. Enter zero when all charges are included."
        />
        <Field
          type="number"
          name="penalty"
          min={0}
          step="any"
          label="Cost to change or cancel previous offer"
          placeholder="Unknown"
          hint="Include lost deposits. Enter 0 if there is no penalty."
        />
        <Field type="url" name="url" label="Booking link" value={draft.link} />
        <Field
          name="target"
          type="number"
          min={0}
          step="any"
          label="Target total (optional)"
        />
      </Form>
      {leaders.map((group: any[]) => (
        <div className="options" key={group[0].id}>
          <b>Lowest saved totals · {group[0].terms}</b>
          {group.map((x: any) => (
            <div key={x.id} className="row">
              <span>{x.title}</span>
              <b>{money(offerTotal(x)!, x.currency)}</b>
            </div>
          ))}
          <small>
            Includes fees and transfers. Recheck availability and switching
            costs.
          </small>
        </div>
      ))}
      <h3>Price history</h3>
      {offers.length === 0 && (
        <small>
          Quotes stay separate from expenses. Save a new quote to check for a
          price drop.
        </small>
      )}
      {offers.map((o: any, i: number) => {
        let previous = offers
            .slice(i + 1)
            .find((v: any) => compareQuotes(v, o)),
          total = offerTotal(o),
          delta = previous ? netDrop(previous, o) : null;
        let target =
          o.target ??
          offers
            .slice(i + 1)
            .find((v: any) => compareQuotes(v, o) && v.target != null)?.target;
        return (
          <div className="story" key={o.id}>
            <b>
              {o.title} ·{" "}
              {total == null
                ? money(o.amount, o.currency) + " + fees unknown"
                : money(total, o.currency)}
            </b>
            <small>
              {o.people} adults · {o.terms} · {o.date} {o.end} · Saved{" "}
              {new Date(o.checked).toLocaleString()}
            </small>
            {previous && (
              <span className="text">
                {delta == null
                  ? "Check cancellation costs before comparing"
                  : delta > 0
                    ? "Potential savings after switching costs · " +
                      money(delta, o.currency)
                    : "No savings after switching costs"}
              </span>
            )}
            {total != null && target != null && (
              <strong>
                {total <= target ? "Target reached" : "Target"} ·{" "}
                {money(target, o.currency)}
              </strong>
            )}
            {webURL(o.link) && (
              <a
                className="text"
                rel="noreferrer"
                target="_blank"
                href={o.link}
              >
                View offer ↗
              </a>
            )}
            <button
              className="text"
              onClick={() =>
                edit(
                  (a: Trip) =>
                    (a.offers = a.offers!.filter((x) => x.id !== o.id)),
                )
              }
            >
              Remove quote
            </button>
          </div>
        );
      })}
    </div>
  );
}
export function ReceiptPreview({ c }: any) {
  const [s, load] = useState("Loading…");
  useEffect(() => {
    get("file:" + c.modal.x.id)
      .then((file) => file?.text())
      .then((v) => load(v || "Missing file"))
      .catch(() => load("Could not open file."));
  }, []);
  return (
    <pre
      style={{
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        font: "inherit",
      }}
    >
      {s}
    </pre>
  );
}
export function CurrencyTools({ t }: any) {
  const [to, change] = useState(t.currency === "USD" ? "EUR" : "USD"),
    [msg, say] = useState("");
  return (
    <details className="options">
      <summary>Convert recorded trip cost</summary>
      <div className="stack">
        <select
          aria-label="Convert to"
          value={to}
          onChange={(e) => {
            change(e.target.value);
            say("");
          }}
        >
          {currencyList.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          className="secondary"
          onClick={async () => {
            try {
              say("Checking…");
              let r = await fetch(
                  "https://api.frankfurter.dev/v2/rate/" +
                    t.currency +
                    "/" +
                    to,
                  { signal: AbortSignal.timeout(8000) },
                ),
                j = await r.json();
              if (!j.rate) throw Error();
              say(
                money(ledger(t).total * j.rate, to) +
                  " · 1 " +
                  t.currency +
                  " = " +
                  j.rate +
                  " " +
                  to +
                  " · " +
                  j.date,
              );
            } catch {
              say("Rate unavailable. Try another currency.");
            }
          }}
        >
          Get reference rate
        </button>
        <small>{msg} · Frankfurter. Recorded amounts stay unchanged.</small>
      </div>
    </details>
  );
}
