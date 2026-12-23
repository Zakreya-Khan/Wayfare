import { AirDropPanel } from "./AirDrop";
import { HomeSync } from "./HomeApp";
import { isDrop, isHome } from "./local";
import { Devices } from "./Devices";
import { WalletView, TakeAway } from "./Wallet";
import {
  isMacApp,
  isPhone,
  isApple,
  isPersonal,
  encodeBlob,
  host,
} from "./local";
import { offlinePlaces } from "./offlineMap";
import { Discover } from "./Discover";
import { Clip, MapImport, OfflineCheck } from "./Imports";
import {
  Bookings,
  Daily,
  Reservation,
  ReceiptPreview,
  ReceiptCosts,
  PricePanel,
  FlightInputs,
  CurrencyTools,
} from "./TravelUI";
import {
  instant,
  pointsFor,
  air,
  local,
  length,
  scheduleCards,
  projected,
  parseEmail,
} from "./travel";
import { Inbox, Tools } from "./Tools";
import { native } from "./device";
import React, { useEffect, useState, useRef } from "react";
import { get, set, del } from "./local";
import { DateTime as DT } from "luxon";
import Papa from "papaparse";
import {
  Plane,
  Bookmark,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  Download,
  FileText,
  Hotel,
  Layers,
  Lock,
  MapPin,
  MoreHorizontal,
  Navigation,
  Plus,
  Search,
  Settings,
  Share2,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
  NotebookPen,
  Undo2,
  Redo2,
  Calendar,
  CloudCheck,
  Square,
  CheckSquare,
  Printer,
  Locate,
  Sun,
  AlertTriangle,
  Camera,
  Star,
  Pencil,
  ExternalLink,
  FolderOpen,
} from "lucide-react";
import {
  uid,
  blankDay,
  newTrip,
  dateOf,
  dateText,
  minute,
  clock,
  timeInput,
  schedule,
  span,
  visit,
  venue,
  leg,
  modes,
  optimize,
  money,
  ledger,
  distance,
  type Trip,
  type Venue,
  type Stop,
} from "./domain";
import { sample, img, paris } from "./seed";
import {
  addVenue,
  search,
  pointKey,
  fetchLeg,
  urlFor,
  pretty,
  calendar,
  backup,
  restore,
  download,
  kinds,
  zoneList,
  currencyList,
  esc,
} from "./io";
import { Faces, Photo } from "./main";
import { Live } from "./live";
const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();
export function Field({ label, value, options, hint, ...args }: any) {
  return (
    <label className="field">
      {label}
      {options ? (
        <select defaultValue={value} {...args}>
          {options.map((o: any) =>
            Array.isArray(o) ? (
              <option key={o[0]} value={o[0]}>
                {o[1]}
              </option>
            ) : (
              <option key={o}>{o}</option>
            ),
          )}
        </select>
      ) : args.multiline ? (
        <textarea
          rows={3}
          defaultValue={value}
          {...{ ...args, multiline: undefined }}
        />
      ) : (
        <input defaultValue={value} {...args} />
      )}
      {hint && <small>{hint}</small>}
    </label>
  );
}
const optionsDays = (t: Trip) =>
  t.days.map((d, i) => [
    i,
    "Day " + (i + 1) + " · " + dateText(dateOf(t, i), "MMM d"),
  ]);
const safe = (fn: any, c: any) => async () => {
  try {
    await fn();
  } catch (e: any) {
    c.notify(e.message || "Check the file and try again");
  }
};
export function Form({ submit, children, cta = "Save", footer }: any) {
  const [error, setError] = useState(""),
    [busy, b] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        b(true);
        try {
          await submit(new FormData(e.currentTarget));
        } catch (e: any) {
          setError(e.message || "Could not save");
        } finally {
          b(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <div className="formbar">
        {footer}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Saving…" : cta}
        </button>
      </div>
    </form>
  );
}
function Btn({ icon: Icon = ChevronRight, children, ...props }: any) {
  return (
    <button type="button" className="linebtn" {...props}>
      <Icon />
      <span>{children}</span>
      <ChevronRight />
    </button>
  );
}
function FilePicker({ multiple = true }: any) {
  return (
    <label className="field">
      Attach tickets, images or documents
      <input
        name="uploads"
        type="file"
        multiple={multiple}
        accept="application/pdf,image/png,image/jpeg,image/webp,text/plain,.pkpass,application/vnd.apple.pkpass"
      />
      <small>Saved on this device. Up to 20 MB per file.</small>
    </label>
  );
}
async function upload(f: FormData) {
  let uploads = [];
  for (let file of f.getAll("uploads") as File[]) {
    if (!file.size) continue;
    const mime = file.name.toLowerCase().endsWith(".pkpass")
      ? "application/vnd.apple.pkpass"
      : file.type;
    if (
      ![
        "application/vnd.apple.pkpass",
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/webp",
        "text/plain",
      ].includes(mime) ||
      file.size > 2e7
    )
      throw Error(
        "Use a Wallet pass, PDF, JPG, PNG, WebP or text file under 20 MB",
      );
    let id = uid();
    await set("file:" + id, file);
    uploads.push({ id, name: file.name, type: mime, size: file.size });
  }
  return uploads;
}
export function Files({ c, ids, manage = false }: any) {
  const [states, update] = useState<any>({});
  let files = c.t.files.filter((f: any) => !ids || ids.includes(f.id));
  useEffect(() => {
    for (const f of files)
      get("file:" + f.id)
        .then(async (blob) => {
          let ok = blob && blob.size === f.size && (await blob.arrayBuffer());
          update((old: any) => ({
            ...old,
            [f.id]: ok ? "Ready offline" : "Missing",
          }));
        })
        .catch(() => update((old: any) => ({ ...old, [f.id]: "Unreadable" })));
  }, [c.t]);
  return (
    <>
      {files.map((f: any) => (
        <div className="row file" key={f.id}>
          <FileText />
          <button
            type="button"
            className="grow start"
            onClick={safe(async () => {
              let blob = await get("file:" + f.id);
              if (!blob) throw Error("File unavailable on this device");
              if (blob.type === "text/plain")
                return c.show("preview", { x: f });
              if (f.name.toLowerCase().endsWith(".pkpass")) {
                if (!isPhone) return download(blob, f.name);
                return host("pass", { value: await encodeBlob(blob) });
              }
              if (isApple)
                return host("preview", {
                  value: await encodeBlob(blob),
                  mime: blob.type,
                });
              if (native) return download(blob, f.name);
              if (
                [
                  "image/png",
                  "image/jpeg",
                  "image/webp",
                  "application/pdf",
                  "text/plain",
                ].includes(blob.type)
              ) {
                let url = URL.createObjectURL(blob);
                window.open(url, "_blank", "noopener");
                setTimeout(() => URL.revokeObjectURL(url), 60000);
              } else download(blob, f.name);
            }, c)}
          >
            {f.name}
            <small>{states[f.id] || "Checking…"}</small>
          </button>
          <button
            className="icon"
            type="button"
            title="Download"
            onClick={safe(async () => {
              let b = await get("file:" + f.id);
              if (b) download(b, f.name);
              else throw Error("File missing");
            }, c)}
          >
            <Download />
          </button>
          {manage && (
            <button
              type="button"
              className="icon"
              title="Remove from trip"
              onClick={() => {
                if (
                  !confirm(
                    "Remove this file from the trip, including all linked entries?",
                  )
                )
                  return;
                c.edit((a: Trip) => {
                  a.files = a.files.filter((x) => x.id !== f.id);
                  for (let item of [
                    ...a.bookings,
                    ...a.journal,
                    ...(a.parked || []),
                    ...a.days.flatMap((d) => d.stops),
                  ])
                    if (item.files)
                      item.files = item.files.filter(
                        (id: string) => id !== f.id,
                      );
                }, "Attachment removed · Undo available");
              }}
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
    </>
  );
}
function TripEditor({ c }: any) {
  let { t, modal: m, db, switchTrip, edit, show } = c,
    old = m.existing ? t : null;
  const [cover, setCover] = useState(old?.cover || "travel"),
    [matches, result] = useState<any[]>([]),
    [home, center] = useState<number[] | undefined>(old?.home),
    [hint, say] = useState("");
  const find = async () => {
    let dest = (
      document.querySelector("dialog [name=dest]") as HTMLInputElement
    ).value.trim();
    if (!dest) return say("Enter a city first.");
    say("Looking up city…");
    result([]);
    try {
      let res = await fetch(
          "https://geocoding-api.open-meteo.com/v1/search?count=5&name=" +
            encodeURIComponent(dest.split(",")[0]),
          { signal: AbortSignal.timeout(8000) },
        ),
        rows = (await res.json()).results || [];
      result(rows);
      say(
        rows.length
          ? "Choose a location to center the map and set its time zone."
          : "City not found. Set the time zone manually.",
      );
    } catch {
      say(
        "City lookup unavailable. Enter a destination and choose the time zone below.",
      );
    }
  };
  return (
    <Form
      cta={old ? "Save trip" : "Create trip"}
      footer={
        old && (
          <button
            type="button"
            className="danger"
            onClick={() => show("removeTrip")}
          >
            Delete
          </button>
        )
      }
      submit={async (f: FormData) => {
        const dest = field(f, "dest"),
          name = field(f, "name") || dest,
          date = field(f, "date"),
          end = field(f, "end"),
          len =
            date && end
              ? Math.round(
                  DT.fromISO(end).diff(DT.fromISO(date), "days").days,
                ) + 1
              : Number(field(f, "len")),
          zone = field(f, "zone");
        if (len < 1 || len > 366 || !Number.isFinite(len))
          throw Error(
            "Choose 1 to 366 days with an end on or after the start.",
          );
        if (!name || !dest) throw Error("Enter a destination.");
        if (!date && end)
          throw Error("Set a start date or clear the end date.");
        if (old) {
          if (old.days.slice(len).some((d: any) => d.stops.length || d.note))
            throw Error(
              "Move stops and notes off removed days before shortening.",
            );
          if (
            old.date !== date &&
            old.days.some((d: any) => d.stops.some((s: Stop) => s.locked)) &&
            !confirm(
              "Move fixed visits to the new dates? Original booking dates will stay unchanged.",
            )
          )
            return;
          edit((x: Trip) => {
            Object.assign(x, {
              name,
              destination: dest,
              date,
              zone,
              cover,
              home,
            });
            while (x.days.length < len) x.days.push(blankDay());
            x.days = x.days.slice(0, len);
          });
        } else {
          let x = newTrip(
            name,
            dest,
            date,
            len,
            zone,
            [
              "Me",
              ...field(f, "members")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            ],
            field(f, "currency"),
          );
          x.cover = cover;
          x.home = home;
          switchTrip(x);
        }
      }}
    >
      <Field
        name="dest"
        label="Destination"
        value={old?.destination}
        placeholder="City or region"
        onChange={() => {
          result([]);
          say("");
          center(undefined);
        }}
        required
      />
      <div>
        <button className="text" type="button" onClick={find}>
          <Locate />
          Find city & time zone
        </button>
        <small>{hint || "Optional city lookup via Open-Meteo"}</small>
        {matches.map((a) => (
          <Btn
            key={a.id}
            icon={MapPin}
            onClick={() => {
              center([a.latitude, a.longitude]);
              result([]);
              let zone = document.querySelector(
                "dialog [name=zone]",
              ) as HTMLSelectElement;
              if (zoneList.includes(a.timezone)) zone.value = a.timezone;
              say(a.name + ", " + a.country + " · " + zone.value);
            }}
          >
            {a.name} · {a.admin1} · {a.country}
          </Btn>
        ))}
      </div>
      <Field
        name="name"
        label="Trip name"
        value={old?.name}
        placeholder="Use destination as title"
      />
      <div className="fields">
        <Field type="date" name="date" label="Start date" value={old?.date} />
        <Field
          type="date"
          name="end"
          label="End date"
          value={old ? dateOf(t, t.days.length - 1) : undefined}
        />
      </div>
      <div className="fields">
        <Field
          type="number"
          name="len"
          label="Days if no end date"
          min="1"
          max="366"
          value={old?.days.length || 3}
        />
        <Field
          name="zone"
          label="Destination time zone"
          options={zoneList}
          value={old?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone}
        />
      </div>
      {!old && (
        <>
          <Field
            name="currency"
            label="Budget currency"
            options={currencyList}
            value="USD"
          />
          <Field
            label="Tripmates"
            name="members"
            placeholder="Names separated by commas"
          />
        </>
      )}
      <b>Cover</b>
      <div className="covers">
        {["travel", "cover", "wide", "16", "7"].map((v) => (
          <button
            key={v}
            type="button"
            className={cover === v ? "chosen" : ""}
            onClick={() => setCover(v)}
          >
            <img src={img(v)} />
          </button>
        ))}
      </div>
      <label className="field">
        Or use your own photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            let f = e.target.files?.[0];
            if (f) {
              if (f.size > 2e6) return c.notify("Choose a photo under 2 MB");
              let reader = new FileReader();
              reader.onload = () => setCover(String(reader.result));
              reader.readAsDataURL(f);
            }
          }}
        />
      </label>
    </Form>
  );
}
function SearchPlaces({ c, tripOnly = false }: any) {
  let { t, d, show, modal: m, add, edit } = c;
  let [q, setQ] = useState(""),
    [results, setResults] = useState<Venue[]>([]),
    [hint, h] = useState(""),
    [busy, b] = useState(false);
  const list = Array.from(
    new Map<string, Venue>(
      [
        ...t.places,
        ...(!tripOnly ? offlinePlaces(q) : []),
        ...paris
          .filter(
            (p) =>
              p.address
                .split(", ")
                .some((x) =>
                  t.destination.toLowerCase().includes(x.toLowerCase()),
                ) ||
              (t.destination.toLowerCase().includes("paris") &&
                p.zone === "Europe/Paris"),
          )
          .filter((p) => !t.places.some((v: Venue) => v.id === p.id)),
      ].map((p: Venue) => [p.id, p] as [string, Venue]),
    ).values(),
  ).filter((p) =>
    (p.name + " " + p.address + " " + p.kind)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const includes = (x: any) =>
    String(x || "")
      .toLowerCase()
      .includes(q.toLowerCase());
  async function find() {
    if (!q.trim() || busy) return;
    b(true);
    h("Searching…");
    try {
      const v = t.places.find((v: Venue) => v.lat != null);
      let r = await search(q, v ? [v.lat, v.lng] : t.home);
      setResults(r);
      h(
        r.length
          ? "OpenStreetMap results via Photon"
          : "No matches. Add a custom place below.",
      );
    } catch {
      h("Online search is unavailable. Enter a name or drop a pin on the map.");
    } finally {
      b(false);
    }
  }
  return (
    <div className="stack">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!tripOnly) find();
        }}
      >
        <input
          autoFocus
          className="grow input"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setResults([]);
            h("");
          }}
          placeholder={
            tripOnly
              ? "Find stops, bookings and notes"
              : "Search any place or address"
          }
        />
        {!tripOnly && (
          <button className="primary" disabled={!q.trim() || busy}>
            Search
          </button>
        )}
      </form>
      {tripOnly ? (
        <>
          {q.trim() &&
            t.days.map((d: any, i: number) =>
              includes(d.title + " " + d.note) ? (
                <Btn
                  key={d.id}
                  icon={NotebookPen}
                  onClick={() => {
                    c.goDay(i);
                    c.close();
                  }}
                >
                  Day {i + 1} · {d.title || dateText(dateOf(t, i))}
                  <small>{d.note}</small>
                </Btn>
              ) : null,
            )}
          {q.trim() &&
            t.costs
              .filter(
                (v: any) =>
                  includes(v.label + " " + v.category + " " + v.amount) &&
                  !v.transfer,
              )
              .map((x: any) => (
                <Btn
                  key={x.id}
                  icon={Wallet}
                  onClick={() => show("expense", { x })}
                >
                  {x.label} · {money(x.amount, x.currency)}
                </Btn>
              ))}
          {t.days.flatMap((dd: any, j: number) =>
            dd.stops.map((s: Stop, i: number) => {
              let v = venue(t, s);
              return includes([v.name, v.address, v.memo, s.note].join(" ")) ? (
                <Btn
                  key={s.id}
                  icon={MapPin}
                  onClick={() => {
                    c.goDay(j);
                    show("visit", { index: i });
                  }}
                >
                  {v.name}
                  <small>
                    Day {j + 1} · {v.address}
                  </small>
                </Btn>
              ) : null;
            }),
          )}
          {t.bookings
            .filter((x: any) => includes(Object.values(x).join(" ")))
            .map((x: any) => (
              <Btn
                key={x.id}
                icon={Plane}
                onClick={() => show("reservation", { x })}
              >
                {x.name}
                <small>{x.ref}</small>
              </Btn>
            ))}
          {list
            .filter((p) => t.places.some((v: Venue) => v.id === p.id))
            .map((p) => (
              <Btn key={p.id} icon={Bookmark} onClick={() => add(p)}>
                {p.name}
              </Btn>
            ))}
          {includes(t.notes) && t.notes && (
            <Btn
              icon={NotebookPen}
              onClick={() => {
                c.go("Lists");
                c.close();
              }}
            >
              {t.notes}
            </Btn>
          )}
          <Files
            c={c}
            ids={t.files
              .filter((x: any) => includes(x.name))
              .map((x: any) => x.id)}
          />
        </>
      ) : (
        <>
          <button
            className="secondary"
            onClick={() =>
              show("visit", {
                add: true,
                p: { id: uid(), kind: "Activity", name: q, address: "" },
                save: m.save,
              })
            }
          >
            <Plus /> Add{" "}
            {q ? "“" + q + "” manually" : "a custom place or event"}
          </button>
          <small>
            {hint ||
              "Enter a search to look online or pick a local suggestion."}
          </small>
          <div>
            {[...results, ...list].slice(0, 30).map((p: Venue, i: number) => (
              <button
                key={i}
                className="searchresult"
                onClick={() => show("visit", { p, add: true, save: m.save })}
              >
                <Photo p={p} />
                <span className="grow">
                  {p.name}
                  <small>{p.address || p.kind}</small>
                </span>
                <Plus />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
function VisitEditor({ c }: any) {
  let { t, d, day, edit, show, modal: m } = c,
    s: Stop = m.add ? visit(m.p) : d.stops[m.index],
    p = m.add ? m.p : venue(t, s),
    [locked, setLocked] = useState(s.locked),
    [save, setSave] = useState(!!m.save);
  return (
    <Form
      cta={save ? "Save place" : m.add ? "Add to itinerary" : "Save stop"}
      footer={
        !m.add && (
          <button
            type="button"
            className="danger"
            onClick={() => show("stopmenu", { index: m.index })}
          >
            More actions
          </button>
        )
      }
      submit={async (f: FormData) => {
        let val = (n: string) => field(f, n),
          idx = Number(val("day")),
          start = val("start"),
          lat = val("lat"),
          lng = val("lng");
        if (!!lat !== !!lng)
          throw Error("Provide both coordinates or leave both empty.");
        let v = {
          ...p,
          name: val("name"),
          kind: val("kind"),
          address: val("address"),
          memo: val("memo"),
          zone: val("zone"),
          opens: val("opens"),
          closes: val("closes"),
          lat: lat ? Number(lat) : undefined,
          lng: lng ? Number(lng) : undefined,
        };
        if (!v.name) throw Error("Enter a place or event name");
        let files = await upload(f);
        edit(
          (x: Trip, d: any) => {
            let a = addVenue(x, v);
            Object.assign(a, { ...v, id: a.id });
            x.files.push(...files);
            if (save) {
              let list = x.lists[Number(val("list"))];
              if (!list.ids.includes(a.id)) list.ids.push(a.id);
              return;
            }
            const item = {
              ...s,
              place: a.id,
              start,
              mins: Number(val("mins")),
              locked: locked && !!start,
              note: val("note"),
              visited: f.has("visited"),
              files: [...(s.files || []), ...files.map((r) => r.id)],
            };
            if (m.add || idx !== day) {
              if (!m.add) d.stops.splice(m.index, 1);
              x.days[idx].stops.push(item);
            } else d.stops[m.index] = item;
          },
          save ? "Place saved" : "Itinerary updated",
        );
        if (!save) {
          c.goDay(idx);
          c.go("Itinerary");
        }
      }}
    >
      {m.add && (
        <div className="tabs">
          <button
            type="button"
            className={!save ? "sel" : ""}
            onClick={() => setSave(false)}
          >
            Itinerary
          </button>
          <button
            type="button"
            className={save ? "sel" : ""}
            onClick={() => setSave(true)}
          >
            Saved list
          </button>
        </div>
      )}
      <div className="row">
        {p.pic && <Photo p={p} />}
        <Field label="Name" name="name" value={p.name} required />
      </div>
      <div className="fields">
        <Field name="kind" label="Category" value={p.kind} options={kinds} />
        {save ? (
          <Field
            label="List"
            name="list"
            options={t.lists.map((l: any, i: number) => [i, l.title])}
          />
        ) : (
          <Field
            label="Schedule for"
            name="day"
            value={day}
            options={optionsDays(t)}
          />
        )}
      </div>
      {!save && (
        <>
          <div className="fields">
            <Field
              type="time"
              name="start"
              label={locked ? "Fixed start" : "Earliest start"}
              value={s.start}
              required={locked}
            />
            <Field
              label="Duration (minutes)"
              name="mins"
              type="number"
              min="1"
              max="4320"
              value={s.mins}
              required
            />
          </div>
          <div className="row">
            <label className="check">
              <input
                type="checkbox"
                checked={locked}
                onChange={(e) => setLocked(e.target.checked)}
              />
              Lock start time
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="visited"
                defaultChecked={s.visited}
              />
              Visited
            </label>
          </div>
          <Field
            label="Visit notes"
            name="note"
            multiline
            value={s.note}
            placeholder="Meeting point, tickets, reminders…"
          />
        </>
      )}
      <Field name="address" label="Address" value={p.address} />
      <details className="options">
        <summary>Location, time zone & opening hours</summary>
        <div className="stack">
          <div className="fields">
            <Field
              type="number"
              step="any"
              min="-90"
              max="90"
              label="Latitude"
              name="lat"
              value={p.lat}
            />
            <Field
              type="number"
              label="Longitude"
              name="lng"
              min="-180"
              max="180"
              step="any"
              value={p.lng}
            />
          </div>
          <Field
            label="Local time zone"
            name="zone"
            options={zoneList}
            value={p.zone || t.zone}
          />
          <div className="fields">
            <Field label="Opens" name="opens" type="time" value={p.opens} />
            <Field label="Closes" name="closes" type="time" value={p.closes} />
          </div>
          <Field
            name="memo"
            label="Venue notes · shared across visits"
            multiline
            value={p.memo}
          />
        </div>
      </details>
      {!save && (
        <>
          <Files c={c} ids={s.files || []} />
          <FilePicker />
        </>
      )}
      {p.lat != null && (
        <a className="text" href={urlFor(p)} target="_blank">
          Open directions <ArrowRight />
        </a>
      )}
    </Form>
  );
}
function Optimize({ c }: any) {
  let { t, d, edit, rows, show } = c,
    [delay, setDelay] = useState(0),
    [ends, keep] = useState(false);
  const { valid, excluded, order } = optimize(t, d, delay, ends),
    next = schedule(t, d, order, delay);
  const before = schedule(t, d, d.stops, delay);
  const travel = (a: any[]) => a.reduce((n, r) => n + (r.l?.min || 0), 0);
  let changed =
    order.map((s) => s.id).join() !== d.stops.map((s: Stop) => s.id).join() ||
    delay > 0;
  return (
    <div className="stack">
      <p>
        Keep locked bookings in place and fit flexible visits around them.
        Estimates use straight-line distances with a travel allowance unless a
        route or manual duration is set.
      </p>
      <label className="field">
        Leaving {delay} minutes late
        <input
          type="range"
          min="0"
          max="180"
          step="5"
          value={delay}
          onChange={(e) => setDelay(+e.target.value)}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={ends}
          onChange={(e) => keep(e.target.checked)}
        />
        Keep first and last stops in place
      </label>
      <div className="fields">
        {[0, 20, 60].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setDelay(n)}
            className={delay === n ? "soft" : "secondary"}
          >
            {n ? n + " min late" : "On time"}
          </button>
        ))}
      </div>
      <details
        className="options"
        open={delay > 0 || rows.some((r: any) => r.error)}
      >
        <summary>Current order {delay ? "with delay" : ""}</summary>
        {before.map((r) => (
          <p key={r.s.id}>
            {r.time} · {r.p.name} <b className="problem">{r.error}</b>
            {r.s.locked && !r.error && (
              <small>{r.begin - r.arrival} min to spare</small>
            )}
          </p>
        ))}
      </details>
      <h3>Suggested order</h3>
      <div className={valid ? "info" : "warning"}>
        {!valid
          ? "The fixed stops cannot all fit. Check the times and missing legs."
          : changed
            ? "Travel time: " + span(travel(rows)) + " → " + span(travel(next))
            : "The current order already fits this plan."}
      </div>
      {next.map((r: any, i: number) => (
        <div key={i} className="row">
          <span>
            <b>
              {i + 1}. {r.p.name}
            </b>
            {r.s.locked ? " · Fixed" : ""}
            <small className="problem">{r.error}</small>
          </span>
          <span>{r.time}</span>
        </div>
      ))}
      {excluded.length > 0 && (
        <p className="warning">
          These stops don’t fit and will move to Saved if you apply this plan.{" "}
          {excluded.map((s) => venue(t, s).name).join(", ")}
        </p>
      )}
      <div className="row">
        <button className="secondary" onClick={() => show("day")}>
          Day settings
        </button>
        <button
          className="primary"
          disabled={
            !valid ||
            !changed ||
            !order.length ||
            minute(d.depart) + delay >= 1440
          }
          onClick={() =>
            edit((x: Trip, d: any) => {
              d.depart = timeInput(minute(d.depart) + delay);
              d.stops = order;
              for (let s of excluded)
                if (!x.lists[0].ids.includes(s.place))
                  x.lists[0].ids.push(s.place);
              x.parked = [...(x.parked || []), ...excluded];
            }, "Plan applied · Undo available")
          }
        >
          Apply changes
        </button>
      </div>
    </div>
  );
}
function LegEditor({ c }: any) {
  let { d, t, modal: m, edit } = c,
    s = d.stops[m.index],
    pr = d.stops[m.index - 1],
    a = venue(t, pr),
    b = venue(t, s);
  let [mode, setMode] = useState(s.mode || "Walk"),
    [v, setV] = useState(0),
    [busy, setBusy] = useState(false),
    r = leg(a, b, pr, { ...s, mode, manual: undefined });
  return (
    <Form
      submit={(f: FormData) =>
        edit((t: Trip, d: any) =>
          Object.assign(d.stops[m.index], {
            mode,
            manual: field(f, "minutes") ? +field(f, "minutes") : undefined,
            from: pr.id,
          }),
        )
      }
    >
      <h3>
        {a.name} → {b.name}
      </h3>
      <div className="tabs">
        {modes.map((n) => (
          <button
            key={n}
            type="button"
            className={n === mode ? "sel" : ""}
            onClick={() => setMode(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="info">
        {r.min != null
          ? (r.est ? "Estimated " : "Routed ") +
            span(r.min) +
            " · " +
            r.km.toFixed(1) +
            " km"
          : "Missing coordinates. Enter minutes below."}
        {mode === "Transit" ? " · No live timetable" : ""}
      </p>
      {mode !== "Transit" && Number.isFinite(r.km) && (
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={safe(async () => {
            setBusy(true);
            try {
              await fetchLeg(a, b, mode);
              setV(v + 1);
              c.refresh();
            } finally {
              setBusy(false);
            }
          }, c)}
        >
          {busy ? "Looking up…" : "Look up street route"}
        </button>
      )}
      <Field
        type="number"
        name="minutes"
        min="0"
        max="4320"
        label="Override duration (minutes)"
        value={s.from === pr.id ? s.manual : ""}
        hint="Leave blank to use the automatic time. Street lookup sends these two locations to routing.openstreetmap.de."
      />
      <a
        className="text"
        href={
          urlFor(b, false) +
          "&origin=" +
          encodeURIComponent(a.lat != null ? a.lat + "," + a.lng : a.name) +
          "&travelmode=" +
          (
            {
              Walk: "walking",
              Drive: "driving",
              Transit: "transit",
              Bike: "bicycling",
            } as any
          )[mode]
        }
        target="_blank"
      >
        Open leg in Google Maps ↗
      </a>
    </Form>
  );
}
function Booking({ c }: any) {
  let { t, d, edit, modal: m, day } = c,
    x = m.x || m.draft || {},
    [type, change] = useState(x.type || "Flight"),
    [suggest, parse] = useState("");
  const pasted = () => {
    let ref = suggest.match(
        /(?:ref(?:erence)?|confirmation|booking)\s*(?:number|no\.?|id|code)?[:#\s-]+([a-z0-9-]{4,})/i,
      )?.[1],
      date = suggest.match(/\d{4}-\d{2}-\d{2}/)?.[0],
      tm = suggest.match(/\d\d:\d\d/)?.[0];
    for (let [key, val] of Object.entries({
      ref,
      date,
      time: tm,
      name: suggest.split("\n")[0]?.slice(0, 80),
      note: suggest,
    })) {
      let el = document.querySelector(
        '[name="' + key + '"]',
      ) as HTMLInputElement;
      if (val && el) el.value = val;
    }
    c.notify("Draft filled · Check each field before saving");
  };
  return (
    <Form
      cta="Save reservation"
      footer={
        x.id && (
          <button
            className="danger"
            type="button"
            onClick={() => {
              if (
                confirm(
                  "Delete reservation and linked timeline entries? Expenses and files will remain.",
                )
              )
                edit((t: Trip) => {
                  t.bookings = t.bookings.filter((b) => b.id !== x.id);
                  t.days.forEach(
                    (d) =>
                      (d.stops = d.stops.filter((s) => s.booking !== x.id)),
                  );
                });
            }}
          >
            Delete
          </button>
        )
      }
      submit={async (f: FormData) => {
        let a = (k: string) => field(f, k),
          id = x.id || uid(),
          amount = Number(a("amount")),
          files = await upload(f),
          b: any = {
            ...x,
            id,
            type,
            name: a("name"),
            ref: a("ref"),
            date: a("date"),
            end: a("end"),
            time: a("time"),
            finish: a("finish"),
            note: a("note"),
            address: a("address"),
            zone: a("zone"),
            timeline: f.has("attach"),
            ...(type === "Flight"
              ? {
                  origin: a("origin"),
                  destination: a("destination"),
                  carrier: a("carrier"),
                  number: a("number").toUpperCase(),
                  destinationZone: a("destinationZone"),
                }
              : {
                  origin: undefined,
                  destination: undefined,
                  destinationZone: undefined,
                }),
            ...(type === "Car"
              ? {
                  pickupCode: a("pickupCode").toUpperCase(),
                  returnCode: a("returnCode").toUpperCase(),
                }
              : {}),
            policy: a("policy"),
            files: [...(x.files || []), ...files.map((f) => f.id)],
          };
        if (b.end && b.end < b.date)
          throw Error("End date must follow start date");
        const match = (s: string) =>
          t.days.findIndex((_: any, i: number) => s && dateOf(t, i) === s);
        const attach = f.has("attach");
        if (b.finish && !b.end) b.end = b.date;
        if (
          b.finish &&
          b.time &&
          (!(length(b) > 0) || !local(b).isValid || !local(b, true).isValid)
        )
          throw Error("Check local times, dates and time zones for this trip.");
        if (x.address !== b.address) {
          delete b.point;
          delete b.arrivalPoint;
        }
        if (type === "Flight" && b.origin && b.origin === b.destination)
          throw Error("Check the arrival airport.");
        if (
          attach &&
          t.date &&
          (match(b.date) < 0 || (b.end && match(b.end) < 0))
        )
          throw Error(
            "The reservation falls outside this trip. Extend the trip dates or disable the timeline entry.",
          );
        if (
          [
            "type",
            "zone",
            "destinationZone",
            "date",
            "number",
            "origin",
            "destination",
            "time",
            "end",
            "finish",
          ].some((k) => x[k] !== b[k])
        ) {
          delete b.flightState;
          delete b.previous;
        }
        if (
          !x.id &&
          b.ref &&
          t.bookings.some(
            (v: any) =>
              v.ref === b.ref && v.date === b.date && v.name === b.name,
          ) &&
          !confirm("A matching reservation already exists. Keep both?")
        )
          return;
        edit((t: Trip) => {
          t.files.push(...files);
          t.bookings = t.bookings.filter((y) => y.id !== id).concat(b);
          t.days.forEach(
            (d) => (d.stops = d.stops.filter((s) => s.booking !== id)),
          );
          if (!x.id && amount > 0)
            t.costs.push({
              id: uid(),
              label: b.name,
              date: b.date,
              amount,
              paid: 0,
              currency: t.currency,
              rate: 1,
              by: t.members[0].id,
              category: type === "Stay" ? "Stay" : "Transport",
              shares: Object.fromEntries(t.members.map((p) => [p.id, 1])),
              due: "",
              booking: id,
            });
        });
      }}
    >
      {!x.id && (
        <details className="options">
          <summary>Paste a confirmation</summary>
          <textarea
            value={suggest}
            onChange={(e) => parse(e.target.value)}
            placeholder="Paste text with an ISO date, time and booking reference"
          />
          <button type="button" className="soft" onClick={pasted}>
            Fill draft from text
          </button>
        </details>
      )}
      <div className="fields">
        <Field
          label="Type"
          options={[
            "Flight",
            "Stay",
            "Train",
            "Bus",
            "Ferry",
            "Car",
            "Tour",
            "Meal",
            "Transfer",
            "Other",
          ]}
          value={type}
          onChange={(e: any) => change(e.target.value)}
        />
        <Field name="ref" label="Confirmation" value={x.ref} />
      </div>
      <Field name="name" label="Reservation name" value={x.name} required />
      <Field name="address" label="Location or route" value={x.address} />
      <div className="fields">
        <Field
          type="date"
          name="date"
          label={type === "Stay" ? "Check-in" : "Start date"}
          value={x.date || dateOf(t, day)}
          required
        />
        <Field type="time" name="time" label="Time" value={x.time} />
      </div>
      <div className="fields">
        <Field
          type="date"
          name="end"
          label={type === "Stay" ? "Check-out" : "End date"}
          value={x.end}
        />
        <Field type="time" name="finish" label="Time" value={x.finish} />
      </div>
      {type === "Flight" ? (
        <FlightInputs x={x} t={t} />
      ) : (
        <Field
          name="zone"
          label="Booking time zone"
          options={zoneList}
          value={x.zone || t.zone}
        />
      )}
      {type === "Car" && (
        <div className="fields">
          <Field
            label="Pickup airport"
            name="pickupCode"
            maxLength={3}
            value={x.pickupCode}
          />
          <Field
            name="returnCode"
            label="Return airport"
            maxLength={3}
            value={x.returnCode}
          />
        </div>
      )}
      <label className="check">
        <input
          type="checkbox"
          name="attach"
          defaultChecked={x.timeline !== false}
        />
        Show in itinerary
      </label>
      <Field
        label="Conditions and reminders"
        name="policy"
        value={x.policy}
        multiline
      />
      {!x.id && (
        <Field
          label={"Add estimated cost (" + t.currency + ")"}
          value={x.amount}
          name="amount"
          type="number"
          min="0"
          step=".01"
        />
      )}
      <Field name="note" label="Notes" multiline value={x.note} />
      <Files c={c} ids={x.files || []} />
      <FilePicker />
    </Form>
  );
}
function Expense({ c }: any) {
  let { t, edit, modal: m, day } = c,
    x = m.x || m.draft || {},
    [currency, change] = useState(x.currency || t.currency),
    [refund, setRefund] = useState(x.amount < 0);
  return (
    <Form
      cta="Save expense"
      footer={
        x.id && (
          <button
            type="button"
            className="danger"
            onClick={() =>
              edit(
                (t: Trip) => (t.costs = t.costs.filter((e) => e.id !== x.id)),
              )
            }
          >
            Delete
          </button>
        )
      }
      submit={async (f: FormData) => {
        let a = (k: string) => field(f, k),
          amount = Number(a("amount")) * (refund ? -1 : 1),
          paid =
            a("paid") === "" ? amount : Number(a("paid")) * (refund ? -1 : 1),
          shares = Object.fromEntries(
            t.members.map((p: any) => [p.id, Number(a(p.id))]),
          );
        if (
          Math.abs(paid) > Math.abs(amount) ||
          !Object.values(shares).some((n: any) => n > 0)
        )
          throw Error(
            "Use at least one share and a paid amount within the total.",
          );
        let rate = currency === t.currency ? 1 : Number(a("rate"));
        let e = {
          ...x,
          id: x.id || uid(),
          amount,
          paid,
          unverified: f.has("unverified"),
          label: a("label"),
          currency,
          rate,
          category: a("category"),
          by: a("by"),
          shares,
          date: a("date"),
          due: a("due"),
        };
        edit(
          (t: Trip) =>
            (t.costs = t.costs.filter((v) => v.id !== e.id).concat(e)),
        );
      }}
    >
      <Field
        name="label"
        label="Description"
        required
        value={x.label}
        placeholder="Dinner, museum tickets…"
      />
      <div className="fields">
        <Field
          name="amount"
          type="number"
          min=".001"
          step="any"
          required
          label="Total"
          value={x.amount ? Math.abs(x.amount) : ""}
        />
        <Field
          label="Currency"
          options={currencyList}
          value={currency}
          onChange={(e: any) => change(e.target.value)}
        />
      </div>
      {currency !== t.currency && (
        <Field
          label={t.currency + " for 1 " + currency}
          type="number"
          step="any"
          min=".00000001"
          name="rate"
          required
          value={x.rate}
        />
      )}
      <div className="fields">
        <Field
          name="paid"
          label="Already paid"
          placeholder="Full amount"
          type="number"
          min="0"
          step="any"
          value={x.id ? Math.abs(x.paid) : ""}
        />
        <Field
          name="by"
          label="Paid by"
          value={x.by}
          options={t.members.map((p: any) => [p.id, p.name])}
        />
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={refund}
          onChange={(e) => setRefund(e.target.checked)}
        />
        Refund
      </label>
      {x.unverified && (
        <label className="check">
          <input name="unverified" type="checkbox" defaultChecked />
          Payment unverified · clear when checked
        </label>
      )}
      <Field
        name="category"
        label="Category"
        options={[
          "Flights",
          "Car rental",
          "Lodging",
          "Transit",
          "Food",
          "Transport",
          "Stay",
          "Activities",
          "Shopping",
          "Other",
        ]}
        value={x.category}
      />
      <div className="fields">
        <Field
          type="date"
          label="Expense date"
          name="date"
          value={x.date || dateOf(t, day)}
        />
        <Field type="date" label="Balance due" name="due" value={x.due} />
      </div>
      <h3>Split by shares</h3>
      <small>
        Use 1 each to split evenly, 0 to exclude someone, or set custom weights.
      </small>
      {t.members.map((p: any) => (
        <label key={p.id} className="row">
          {p.name}
          <input
            type="number"
            step="any"
            min="0"
            name={p.id}
            defaultValue={x.shares?.[p.id] ?? (x.id ? 0 : 1)}
            className="short"
          />
        </label>
      ))}
    </Form>
  );
}
function Budget({ c }: any) {
  let { t, edit, show } = c,
    calc = ledger(t),
    who = (id: string) => t.members.find((m: any) => m.id === id)?.name,
    fmt = (v: number) => money(v, t.currency),
    sums: any = Object.create(null);
  let unknown = t.costs.reduce(
    (v: number, x: any) =>
      v + (x.unverified ? (x.amount - x.paid) * x.rate : 0),
    0,
  );
  let [group, setGroup] = useState("category");
  for (const e of t.costs)
    if (!e.transfer) {
      let label = e[group] || "No date";
      sums[label] = (sums[label] || 0) + e.amount * e.rate;
    }
  const csv = () =>
    download(
      Papa.unparse(
        t.costs.map((x: any) => ({
          Date: x.date,
          Description: x.label,
          Category: x.category,
          Amount: x.amount,
          Paid: x.paid,
          Currency: x.currency,
          Rate: x.rate,
          Payer: who(x.by),
          Due: x.due,
          ...Object.fromEntries(
            t.members.map((m: any, i: number) => [
              "Share " + i + " " + m.name,
              x.shares[m.id] || 0,
            ]),
          ),
        })),
        { escapeFormulae: true },
      ),
      "Expenses.csv",
      "text/csv",
    );
  return (
    <>
      <div className="budget">
        <button className="row" onClick={() => show("budget")}>
          Trip budget <Pencil />
        </button>
        <h1>
          {fmt(calc.total)}{" "}
          <small>{t.budget ? "of " + fmt(t.budget) : "recorded"}</small>
        </h1>
        {t.budget > 0 && (
          <progress max={t.budget} value={Math.max(0, calc.total)} />
        )}
        <div className="row">
          <span>
            Paid <b>{fmt(calc.paid)}</b>
          </span>
          <span>
            Due <b>{fmt(calc.total - calc.paid - unknown)}</b>
          </span>
        </div>
        <small>
          {unknown > 0 && (
            <>
              Payment unverified · {fmt(unknown)}
              <br />
            </>
          )}
          {t.budget
            ? fmt(t.budget - calc.total) +
              " left · " +
              fmt(
                (t.budget - calc.total) / Math.max(1, t.days.length - c.day),
              ) +
              " per remaining day from day " +
              (c.day + 1)
            : "Set a budget to track remaining spend."}
        </small>
      </div>
      <ReceiptCosts c={c} />
      <CurrencyTools t={t} />
      <button className="secondary" onClick={() => show("prices")}>
        Price history & comparison
      </button>
      <div className="row">
        <h3>Tripmates</h3>
        <button className="text" onClick={() => show("people")}>
          Manage
        </button>
      </div>
      {calc.people.map((m) => (
        <div className="row" key={m.id}>
          <span>
            <b>{m.name}</b>
            <small>
              Paid {fmt(m.paid)} · Personal cost {fmt(m.share)}
            </small>
          </span>
          <b>
            {m.net === 0
              ? "Settled"
              : m.net > 0
                ? "Gets " + fmt(m.net)
                : "Owes " + fmt(-m.net)}
          </b>
        </div>
      ))}
      {calc.settlements.map((p) => (
        <div key={p.by + p.to} className="row info">
          <span>
            {who(p.by)} pays {who(p.to)} {fmt(p.amount)}
          </span>
          <button
            className="soft"
            onClick={() =>
              edit((t: Trip) =>
                t.costs.push({
                  id: uid(),
                  label: "Settlement to " + who(p.to),
                  date: DT.now().toISODate(),
                  amount: p.amount,
                  paid: p.amount,
                  transfer: true,
                  currency: t.currency,
                  rate: 1,
                  by: p.by,
                  shares: { [p.to]: 1 },
                  category: "Settlement",
                  due: "",
                }),
              )
            }
          >
            Mark paid
          </button>
        </div>
      ))}
      <div className="row">
        <h3>Breakdown</h3>
        <button
          className="text"
          onClick={() => setGroup(group === "date" ? "category" : "date")}
        >
          By {group === "date" ? "category" : "date"}
        </button>
      </div>
      {Object.keys(sums).map((k) => (
        <div className="row" key={k}>
          {k}
          <strong>{fmt(sums[k])}</strong>
        </div>
      ))}
      <div className="row">
        <h3>Expenses</h3>
        <button className="text" onClick={csv}>
          Export CSV
        </button>
      </div>
      {t.costs.map((e: any) => (
        <button
          key={e.id}
          className="item"
          onClick={() =>
            e.transfer
              ? confirm("Remove settlement record?") &&
                edit(
                  (t: Trip) => (t.costs = t.costs.filter((a) => a.id !== e.id)),
                )
              : show("expense", { x: e })
          }
        >
          <Wallet />
          <span className="grow">
            {e.label}
            <small>
              {who(e.by)} · {e.category} · {e.date}
            </small>
            {e.unverified ? (
              <small>Payment unverified</small>
            ) : (
              e.paid !== e.amount && (
                <small>
                  {fmt((e.amount - e.paid) * e.rate)} due {e.due}
                </small>
              )
            )}
          </span>
          {money(e.amount, e.currency)}
        </button>
      ))}
      <div className="fields">
        <button className="secondary" onClick={() => show("costImport")}>
          Import CSV
        </button>
        {!native && (
          <button
            className="secondary"
            onClick={() => {
              if (!isMacApp) return window.print();
              const h = (s: any) =>
                String(s || "")
                  .replaceAll("&", "&amp;")
                  .replaceAll("<", "&lt;")
                  .replaceAll(">", "&gt;");
              const html =
                '<!doctype html><meta charset="utf-8"><style>body{padding:4%;font:14px system-ui;color:#193048}td,th{padding:9px;text-align:left;border-bottom:1px solid #ddd}table{width:100%}tr{break-inside:avoid}</style><h1>' +
                h(t.name) +
                "</h1><h2>" +
                h(fmt(calc.total)) +
                " recorded</h2><p>" +
                h(fmt(calc.paid)) +
                " paid · " +
                h(fmt(unknown)) +
                " unverified</p><table><thead><tr><th>Date</th><th>Expense</th><th>Payer</th><th>Amount</th></tr></thead><tbody>" +
                t.costs
                  .filter((v: any) => !v.transfer)
                  .map(
                    (v: any) =>
                      "<tr><td>" +
                      h(v.date) +
                      "</td><td>" +
                      h(v.label) +
                      "</td><td>" +
                      h(who(v.by)) +
                      "</td><td>" +
                      h(money(v.amount, v.currency)) +
                      "</td></tr>",
                  )
                  .join("") +
                "</tbody></table>";
              void host("print", { html });
            }}
          >
            Print / PDF
          </button>
        )}
      </div>
    </>
  );
}
function JournPhoto({ id }: any) {
  const [url, u] = useState("");
  useEffect(() => {
    let v = "";
    get("file:" + id).then((b) => {
      if (b?.type.startsWith("image/")) {
        v = URL.createObjectURL(b);
        u(v);
      }
    });
    return () => URL.revokeObjectURL(v);
  }, [id]);
  return url ? <img className="journalpic" src={url} /> : null;
}
const labels: any = {
  Explore: "Find a place",
  Saved: "Add place",
  Bookings: "Add booking",
  Budget: "Add expense",
  Lists: "Add task",
  Journal: "New entry",
  Today: "Plan day",
};
export function Panels({ c }: any) {
  let { t, d, rows, day, edit, goDay, go, section, show, add } = c,
    [filter, setFilter] = useState(""),
    [li, setLi] = useState(0),
    [query, setQuery] = useState("");
  let list = t.lists[li] || t.lists[0],
    saved = new Set(t.lists.flatMap((l: any) => l.ids));
  let local = paris.filter((p) =>
    t.destination.toLowerCase().includes("paris")
      ? p.zone === "Europe/Paris"
      : p.address
          .split(", ")
          .some((x) => t.destination.toLowerCase().includes(x.toLowerCase())) &&
        p.zone !== "Europe/Paris",
  );
  let places: Venue[] =
    section === "Explore"
      ? (Array.from(
          new Map([...local, ...t.places].map((p: any) => [p.id, p])).values(),
        ) as Venue[])
      : list.ids
          .map((id: string) => t.places.find((v: Venue) => v.id === id))
          .filter(Boolean);
  let clock = DT.now().setZone(t.zone),
    today = t.days.findIndex(
      (_: any, i: number) => dateOf(t, i) === clock.toISODate(),
    );
  const action = () =>
    section === "Today"
      ? go("Itinerary")
      : show(
          (
            {
              Explore: "add",
              Saved: "add",
              Bookings: "booking",
              Budget: "expense",
              Lists: "task",
              Journal: "journal",
            } as any
          )[section],
          { save: section === "Saved" },
        );
  return (
    <div className="page stack">
      <small className="over">{t.name}</small>
      <div className="row">
        <h1>{section}</h1>
        <button className="primary" onClick={action}>
          <Plus />
          {labels[section]}
        </button>
      </div>
      {["Saved", "Explore"].includes(section) && (
        <>
          {section === "Saved" &&
            t.parked?.map((s: Stop) => (
              <Btn
                key={s.id}
                icon={Clock}
                onClick={() =>
                  edit((a: Trip, b: any) => {
                    a.parked = a.parked!.filter((x) => x.id !== s.id);
                    b.stops.push(s);
                  })
                }
              >
                Restore {venue(t, s).name} to day {day + 1}
                <small>Includes original notes, duration and files</small>
              </Btn>
            ))}
          {section === "Saved" ? (
            <>
              <div className="tabs scroll">
                {t.lists.map((l: any, i: number) => (
                  <button
                    className={l.id === list.id ? "sel" : ""}
                    key={l.id}
                    onClick={() => setLi(i)}
                  >
                    {l.title}
                  </button>
                ))}
                <button onClick={() => show("list")}>
                  <Plus /> List
                </button>
              </div>
              <div className="row">
                <button className="text" onClick={() => show("list", { list })}>
                  Manage list
                </button>
                <button
                  className="secondary"
                  onClick={() => show("fill", { list })}
                >
                  <Spark /> Plan from list
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Explore saved finds, local guides and trip places. Search online
                for any destination.
              </p>
              <button className="soft" onClick={() => show("discover")}>
                Discover nearby & compare weeks
              </button>
              <div className="fields">
                <button className="secondary" onClick={() => show("import")}>
                  Import places
                </button>
                <button className="secondary" onClick={() => show("guides")}>
                  Travel guides
                </button>
              </div>
            </>
          )}
          <div className="fields">
            <input
              value={query}
              placeholder="Filter by name"
              onChange={(e) => setQuery(e.target.value)}
            />
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All categories</option>
              {[...new Set(places.map((p) => p.kind))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          {!places.length && (
            <div className="empty">
              <Compass />
              <h3>Start a collection</h3>
              <p>Use search or click the map to add a place.</p>
            </div>
          )}
          {places
            .filter(
              (p) =>
                (!filter || filter === p.kind) &&
                p.name.toLowerCase().includes(query.toLowerCase()),
            )
            .map((p) => (
              <div
                key={p.id}
                className="item"
                onMouseEnter={() => c.setFocus(p)}
                onMouseLeave={() => c.setFocus(null)}
              >
                <button
                  className="grow start"
                  onClick={() => show("place", { p, list })}
                >
                  <Photo p={p} />
                  <span>
                    {p.name}
                    <small>
                      {p.kind} · {p.address}
                    </small>
                  </span>
                </button>
                <button
                  className="icon"
                  title="Show on map"
                  onClick={() => {
                    c.setExtra(p);
                    c.goMap();
                  }}
                >
                  <MapPin />
                </button>
                <button
                  className="icon"
                  title={
                    section === "Saved" ? "Remove from list" : "Save place"
                  }
                  onClick={() =>
                    edit((t: Trip) => {
                      let a = addVenue(t, p),
                        l = t.lists.find((x) => x.id === list.id)!;
                      if (l.ids.includes(a.id))
                        l.ids = l.ids.filter((x) => x !== a.id);
                      else l.ids.push(a.id);
                    })
                  }
                >
                  <Bookmark
                    color={saved.has(p.id) ? "var(--accent)" : undefined}
                    fill={saved.has(p.id) ? "var(--accent)" : "none"}
                  />
                </button>
                <button
                  className="icon"
                  title="Add to itinerary"
                  onClick={() => add(p)}
                >
                  <Plus />
                </button>
              </div>
            ))}
        </>
      )}
      {section === "Bookings" && (
        <>
          <Bookings c={c} />
          <div className="row">
            <h3>Offline files</h3>
            <button className="soft" onClick={() => show("files")}>
              Upload
            </button>
          </div>
          <Files c={c} manage />
          {!t.files.length && (
            <small>
              No documents yet. Add a PDF or a photo to a stop or booking.
            </small>
          )}
          <button className="secondary" onClick={() => show("offline")}>
            <CloudCheck />
            Check offline access
          </button>
        </>
      )}
      {section === "Budget" && <Budget c={c} />}
      {section === "Lists" && (
        <>
          <button className="secondary" onClick={() => show("notes")}>
            {t.notes || "Add trip notes"}
          </button>
          <div className="fields">
            <button className="secondary" onClick={() => show("pack")}>
              Packing template
            </button>
            <button className="secondary" onClick={() => show("poll")}>
              New group poll
            </button>
          </div>
          {[...new Set<string>(t.todos.map((x: any) => x.list))].map((list) => (
            <div className="stack" key={list}>
              <h3>{list}</h3>
              {t.todos
                .filter((x: any) => x.list === list)
                .map((x: any) => (
                  <div key={x.id} className="row">
                    <button
                      className="icon"
                      onClick={() =>
                        edit(
                          (t: Trip) =>
                            (t.todos.find((y) => y.id === x.id).done = !x.done),
                        )
                      }
                    >
                      {x.done ? <CheckSquare /> : <Square />}
                    </button>
                    <button
                      className="grow start"
                      style={{ textDecoration: x.done ? "line-through" : "" }}
                      onClick={() => show("task", { x })}
                    >
                      {x.name}
                    </button>
                    <small>
                      {x.who} {x.due}
                    </small>
                    <button
                      title="Move up"
                      className="icon"
                      onClick={() =>
                        edit((t: Trip) => {
                          let i = t.todos.findIndex((y) => y.id === x.id);
                          if (i)
                            t.todos.splice(i - 1, 0, ...t.todos.splice(i, 1));
                        })
                      }
                    >
                      <ChevronUp />
                    </button>
                  </div>
                ))}
            </div>
          ))}
          {t.polls.map((x: any) => (
            <button
              className="item"
              key={x.id}
              onClick={() => show("poll", { x })}
            >
              <Users />
              {x.name} · {Object.keys(x.votes).length} votes
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      {section === "Journal" && (
        <>
          <p>
            {
              t.days.flatMap((d: any) => d.stops).filter((s: any) => s.visited)
                .length
            }{" "}
            stops visited · {t.journal.length} memories
          </p>
          <button className="secondary" onClick={() => show("share")}>
            Export trip & photos
          </button>
          {t.journal.map((x: any) => (
            <button
              key={x.id}
              className="story"
              onClick={() => show("journal", { x })}
            >
              <small>{x.date}</small>
              <h3>{x.name}</h3>
              <p>{x.note}</p>
              {x.files.map((id: string) => (
                <JournPhoto key={id} id={id} />
              ))}
            </button>
          ))}
          <h3>Visited places</h3>
          {t.days
            .flatMap((d: any) => d.stops)
            .filter((s: any) => s.visited)
            .map((s: Stop) => (
              <button
                className="item"
                key={s.id}
                onClick={() => show("journal", { place: venue(t, s) })}
              >
                <Photo p={venue(t, s)} />
                {venue(t, s).name}
                <Plus />
              </button>
            ))}
        </>
      )}
      {section === "Today" && (
        <>
          <div className="row">
            <b>
              {clock.toFormat("EEE, MMM d · HH:mm")} · {t.zone}
            </b>
            {today !== -1 && day !== today && (
              <button
                className="text"
                onClick={() => {
                  goDay(today);
                  go("Today");
                }}
              >
                Jump to today
              </button>
            )}
          </div>
          <p>
            {today !== day ? "Previewing day " + (day + 1) + " · " : ""}
            {dateText(dateOf(t, day))}
          </p>
          <Daily c={c} />
          <TodayCard c={c} />
          <Weather key={day} c={c} />
          <button className="secondary" onClick={() => show("navigate")}>
            Navigate the day
          </button>
          <button className="soft" onClick={() => show("optimize")}>
            Running late? Review schedule
          </button>
          {rows.map((r: any) => (
            <div className="story" key={r.s.id}>
              <div className="row">
                <h3>{r.p.name}</h3>
                {r.time}
              </div>
              <p>{r.p.address}</p>
              <small>
                {r.s.note} {r.error}
              </small>
              <Files c={c} ids={r.s.files || []} />
              <div className="row">
                <a href={urlFor(r.p)} target="_blank" className="text">
                  Directions ↗
                </a>
                <button
                  className="secondary"
                  onClick={() =>
                    edit(
                      (t: Trip, d: any) =>
                        (d.stops.find((s: Stop) => s.id === r.s.id).visited =
                          !r.s.visited),
                    )
                  }
                >
                  {r.s.visited ? "Visited ✓" : "Mark visited"}
                </button>
              </div>
            </div>
          ))}
          <h3>Other files</h3>
          <Files c={c} />
        </>
      )}
    </div>
  );
}
function Spark() {
  return <Layers />;
}

function Share({ c }: any) {
  let { t, day } = c,
    [i, choose] = useState(-1),
    [include, includeBookings] = useState(false),
    shared = include
      ? t
      : {
          ...t,
          bookings: [],
          days: t.days.map((d: any) => ({
            ...d,
            stops: d.stops.filter((s: any) => !s.booking),
          })),
        },
    markup = pretty(shared, i);
  function print() {
    if (isMacApp) {
      void host("print", { html: markup });
      return;
    }
    if (native) {
      download(markup, "Itinerary.html", "text/html");
      return;
    }
    let fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;width:0;height:0;border:none";
    fr.onload = () => {
      fr.contentWindow?.print();
      setTimeout(() => fr.remove(), 30000);
    };
    fr.srcdoc = markup;
    document.body.append(fr);
  }
  return (
    <div className="stack">
      <p>
        Share the trip title, dates, stop names, addresses, directions and
        times. Review the preview for sensitive locations.
      </p>
      {!!t.bookings.length && (
        <label className="check">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => includeBookings(e.target.checked)}
          />
          Include booking names, routes, addresses and times in the snapshot and
          guest board
        </label>
      )}
      <Field
        label="Itinerary snapshot"
        options={[[-1, "Whole trip"], ...optionsDays(t)]}
        value={i}
        onChange={(e: any) => choose(+e.target.value)}
      />
      <details className="options">
        <summary>Preview shared itinerary</summary>
        <iframe
          style={{
            width: "100%",
            background: "white",
            height: 260,
            border: "none",
          }}
          sandbox=""
          srcDoc={markup}
        />
      </details>
      <div className="fields">
        <button
          className="primary"
          onClick={() => download(markup, "Itinerary.html", "text/html")}
        >
          <Share2 />
          Save HTML
        </button>
        <button className="secondary" onClick={print}>
          <Printer />
          {native ? "Share file" : "Print / PDF"}
        </button>
      </div>
      <Btn icon={Calendar} onClick={safe(() => calendar(t), c)}>
        Export whole trip to calendar (.ics)
      </Btn>
      <GeoExport c={{ ...c, t: shared }} i={i} />
      <Live c={{ ...c, t: shared }} i={i} />
      <button className="secondary" onClick={() => c.show("offline")}>
        Download offline app
      </button>
      <h3>Private backup</h3>
      <p>
        Includes expenses, confirmations, notes, journal and original files.
        Store this ZIP somewhere private.
      </p>
      <Btn icon={Download} onClick={safe(() => backup(t), c)}>
        Download full trip backup
      </Btn>
      <Btn icon={Upload} onClick={() => c.show("trips")}>
        Restore a trip from a ZIP
      </Btn>
    </div>
  );
}
function Fill({ c }: any) {
  const { t, d, day, edit, modal: m } = c,
    [count, choose] = useState(3),
    [until, end] = useState(t.days.length - 1);
  const existing = t.days.flatMap((d: any) =>
    d.stops.map((s: Stop) => s.place),
  );
  let remaining: Venue[] = t.places.filter(
      (v: Venue) => !existing.includes(v.id) && m.list.ids.includes(v.id),
    ),
    draft = structuredClone(t) as Trip;
  const changes: string[] = [];
  for (let i = day; i <= until && remaining.length; i++) {
    let dest = draft.days[i];
    for (let j = 0; j < count && remaining.length; j++) {
      let last = dest.stops.at(-1);
      if (last) {
        let p = venue(draft, last);
        remaining.sort(
          (a, b) => (distance(p, a) || Infinity) - (distance(p, b) || Infinity),
        );
      }
      let k = remaining.findIndex((v) => {
        let r = schedule(draft, dest, [...dest.stops, visit(v)]).at(-1)!;
        return !r.error && r.end < 1261;
      });
      if (k < 0) break;
      let v = remaining.splice(k, 1)[0];
      dest.stops.push(visit(v));
      changes.push("Day " + (i + 1) + " · " + v.name);
    }
  }
  return (
    <div className="stack">
      <p>
        Starting on day {day + 1}, append nearby unplanned places in one-hour
        slots ending by 9 PM. Existing stops keep their order.
      </p>
      <div className="fields">
        <Field
          label="Stops to add per day"
          options={[1, 2, 3, 4, 5, 6]}
          value={count}
          onChange={(e: any) => choose(+e.target.value)}
        />
        <Field
          label="Last day"
          options={optionsDays(t).slice(day)}
          value={until}
          onChange={(e: any) => end(+e.target.value)}
        />
      </div>
      {changes.map((s) => (
        <div key={s}>{s}</div>
      ))}
      <small>
        {remaining.length} left unscheduled. Check coordinates and daily limits.
      </small>
      <button
        disabled={!changes.length}
        className="primary"
        onClick={() => edit((x: Trip) => (x.days = draft.days))}
      >
        Add {changes.length} stops
      </button>
    </div>
  );
}
function CostImport({ c }: any) {
  let { t, edit } = c,
    [rows, setRows] = useState<any[]>([]),
    [error, err] = useState("");
  async function load(file: File) {
    setRows([]);
    err("");
    try {
      let data = Papa.parse<any>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
      });
      if (data.errors.length) throw Error("Check CSV columns and quoting.");
      let parsed = data.data.map((x, i) => {
        const curr = x.Currency || t.currency,
          rate = curr === t.currency ? 1 : +x.Rate,
          by = x.Payer
            ? t.members.find((p: any) => p.name === x.Payer)
            : t.members[0],
          amt = Number(x.Amount),
          paid = x.Paid === "" || x.Paid == null ? amt : +x.Paid;
        const share = Object.keys(x).some((k) => k.startsWith("Share ")),
          shares = Object.fromEntries(
            t.members.map((m: any, i: number) => [
              m.id,
              share ? Number(x["Share " + i + " " + m.name] || 0) : 1,
            ]),
          );
        if (
          !by ||
          !x.Description ||
          !currencyList.includes(curr) ||
          !Number.isFinite(rate * amt + paid) ||
          rate <= 0 ||
          !amt ||
          Math.abs(paid) > Math.abs(amt) ||
          amt * paid < 0 ||
          !Object.values(shares).some((a: any) => a > 0) ||
          Object.values(shares).some((a: any) => !Number.isFinite(a) || a < 0)
        )
          throw Error(
            "Check amounts, shares, payer and currency on row " + (i + 2),
          );
        return {
          id: uid(),
          label: x.Description,
          amount: amt,
          paid,
          currency: curr,
          category: x.Category || "Other",
          date: x.Date || "",
          due: x.Due || "",
          by: by.id,
          rate,
          shares,
          transfer: x.Category === "Settlement",
        };
      });
      setRows(parsed);
    } catch (e: any) {
      err(e.message);
    }
  }
  return (
    <div className="stack">
      <p>
        Use Description and Amount columns. Optional columns include Date,
        Currency, Rate, Paid, Category, Due and Payer. Rates convert to{" "}
        {t.currency}. By default the first traveler pays and everyone shares
        equally.
      </p>
      <input
        type="file"
        accept=".csv"
        onChange={(e) => e.target.files?.[0] && load(e.target.files[0])}
      />
      {error && <p className="warning">{error}</p>}
      {rows.map((x) => (
        <div key={x.id}>
          {x.label} · {money(x.amount, x.currency)}
        </div>
      ))}
      <button
        className="primary"
        disabled={!rows.length}
        onClick={() => edit((x: Trip) => x.costs.push(...rows))}
      >
        Append {rows.length} expenses
      </button>
    </div>
  );
}
const titles: any = {
  connections: "Service connections",
  navigate: "Day directions",
  reuse: "Reuse a trip",
  journeys: "Visited places",
  discover: "Discover nearby",
  clip: "Save a link",
  reservation: "Booking details",
  preview: "Document",
  reminders: "Tickets & reminders",
  prices: "Compare prices",
  inbox: "Import a confirmation",
  tools: "Travel tools",
  assist: "Trip assistant",
  vault: "Account & sync",
  memories: "Travel memories",
  guide: "Guide studio",
  routeLab: "Road trip planner",
  team: "Group planning",
  trip: "New trip",
  trips: "My trips",
  removeTrip: "Delete trip?",
  settings: "Settings",
  people: "Tripmates",
  more: "Trip menu",
  days: "Manage days",
  day: "Day settings",
  share: "Share & export",
  search: "Search trip",
  add: "Find a place",
  visit: "Stop details",
  leg: "Travel between stops",
  stopmenu: "Stop actions",
  booking: "Reservation",
  expense: "Expense",
  budget: "Trip budget",
  costImport: "Import expenses",
  task: "Task",
  journal: "Journal entry",
  pack: "Packing template",
  notes: "Trip notes",
  poll: "Group poll",
  place: "Place details",
  list: "Saved list",
  fill: "Plan from list",
  import: "Import places",
  guides: "Travel guides",
  files: "Upload files",
  wallet: "Travel wallet",
  offline: "Offline access",
  optimize: "Optimize day",
};
export function Dialog({ c }: any) {
  let { modal: m, close, db } = c;
  let ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="sheethead row">
          <h2 id="modal-title">
            {m.existing ? "Edit trip" : m.add ? "Add place" : titles[m.kind]}
          </h2>
          <button className="icon" title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {m.revision !== db.revision ? (
          <p>Trip changed. Close and reopen to see the latest plan.</p>
        ) : (
          <Content c={c} />
        )}
      </div>
      {c.message && (
        <div role="status" className="toast">
          {c.message}
        </div>
      )}
    </dialog>
  );
}
function Content({ c }: any) {
  let {
      t,
      d,
      day,
      modal: m,
      edit,
      db,
      switchTrip,
      commit,
      goDay,
      show,
      go,
      close,
    } = c,
    x = m.x || {},
    p = m.p,
    s = d.stops[m.index],
    list = m.list;
  const jump = (k: string) => {
    go(k);
    close();
  };
  const openDay = (i: number) => {
    goDay(i);
    jump("Itinerary");
  };
  const remove = (key: string) =>
    x.id && (
      <button
        type="button"
        className="danger"
        onClick={() =>
          edit((a: any) => (a[key] = a[key].filter((y: any) => y.id !== x.id)))
        }
      >
        Delete
      </button>
    );
  const append = () => {
    edit((a: Trip) => a.days.push(blankDay()));
    openDay(t.days.length);
  };
  switch (m.kind) {
    case "wallet":
      return <WalletView c={c} />;
    case "search":
    case "add":
      return <SearchPlaces c={c} tripOnly={m.kind === "search"} />;
    case "share":
      return <Share c={c} />;
    case "trip":
      return <TripEditor c={c} />;
    case "visit":
      return <VisitEditor c={c} />;
    case "optimize":
      return <Optimize c={c} />;
    case "leg":
      return <LegEditor c={c} />;
    case "reservation":
      return <Reservation c={c} />;
    case "prices":
      return <PricePanel c={c} />;
    case "preview":
      return <ReceiptPreview c={c} />;
    case "inbox":
      return <Inbox c={c} />;
    case "connections":
    case "reuse":
    case "journeys":
    case "navigate":
    case "reminders":
    case "vault":
    case "tools":
    case "guide":
    case "memories":
    case "routeLab":
    case "team":
    case "assist":
      return <Tools c={c} />;
    case "booking":
      return <Booking c={c} />;
    case "expense":
      return <Expense c={c} />;
    case "fill":
      return <Fill c={c} />;
    case "costImport":
      return <CostImport c={c} />;
    case "trips":
      return (
        <div className="stack">
          <button className="primary" onClick={() => show("trip")}>
            <Plus />
            New trip
          </button>
          {db.trips.map((v: Trip) => (
            <button
              className="item"
              key={v.id}
              onClick={() => (v.id === t.id ? openDay(day) : switchTrip(v))}
            >
              <img className="photo" alt="" src={img(v.cover)} />
              <span className="grow">
                {v.name}
                <small>
                  {dateText(v.date)} · {v.days.length} days
                </small>
              </span>
              {t.id === v.id ? <Check /> : <ChevronRight />}
            </button>
          ))}
          <Btn
            icon={Copy}
            onClick={() =>
              switchTrip({
                ...structuredClone(t),
                id: uid(),
                name: t.name + " · Copy",
              })
            }
          >
            Duplicate current trip
          </Btn>
          <label className="field">
            Restore private backup as a new trip
            <input
              type="file"
              accept=".zip"
              onChange={(e) => {
                let f = e.target.files?.[0];
                if (f) safe(async () => switchTrip(await restore(f)), c)();
              }}
            />
          </label>
          {db.trash.length > 0 && <h3>Recently deleted</h3>}
          {db.trash.map((v: Trip) => (
            <div className="row" key={v.id}>
              {v.name}
              <button
                className="text"
                onClick={() =>
                  switchTrip(
                    v,
                    db.trips,
                    db.trash.filter((a: Trip) => a.id !== v.id),
                  )
                }
              >
                Restore
              </button>
              <button
                title="Delete permanently"
                className="icon"
                onClick={() => {
                  if (
                    confirm("Permanently delete this trip from this browser?")
                  )
                    c.purge(v);
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <Btn icon={Compass} onClick={() => switchTrip(sample())}>
            Open a fresh Paris example
          </Btn>
        </div>
      );
    case "removeTrip":
      return (
        <div className="stack">
          <p>
            Move {t.name} to Recently deleted? You can restore it from My trips.
          </p>
          <button
            className="danger"
            onClick={() => {
              let list = db.trips.filter((x: Trip) => x.id !== t.id);
              switchTrip(
                list[0] || newTrip("My first trip", "", "", 1, t.zone, ["Me"]),
                list,
                [...db.trash, t],
              );
            }}
          >
            Move to trash
          </button>
        </div>
      );
    case "more":
      return (
        <div className="stack">
          <div className="fields">
            <button className="secondary" onClick={() => show("trips")}>
              <FolderOpen />
              My trips
            </button>
            <button className="primary" onClick={() => show("trip")}>
              <Plus />
              New trip
            </button>
          </div>
          <div className="tilegrid">
            {[
              "Itinerary",
              "Explore",
              "Saved",
              "Bookings",
              "Budget",
              "Lists",
              "Journal",
              "Today",
            ].map((z, i) => {
              let Icon = [
                Calendar,
                Compass,
                Bookmark,
                Plane,
                Wallet,
                CheckSquare,
                NotebookPen,
                Sun,
              ][i];
              return (
                <button key={z} className="secondary" onClick={() => jump(z)}>
                  <Icon />
                  {z}
                </button>
              );
            })}
          </div>
          <div className="fields">
            <button
              className="secondary"
              disabled={!db.history.length}
              onClick={() => c.undo()}
            >
              <Undo2 />
              Undo
            </button>
            <button
              className="secondary"
              disabled={!db.future.length}
              onClick={() => c.undo(true)}
            >
              <Redo2 />
              Redo
            </button>
          </div>
          <Btn icon={Pencil} onClick={() => show("trip", { existing: true })}>
            Edit trip
          </Btn>
          <Btn icon={Users} onClick={() => show("people")}>
            Tripmates
          </Btn>
          <Btn icon={Share2} onClick={() => show("share")}>
            Share & export
          </Btn>
          <Btn icon={Wallet} onClick={() => show("wallet")}>
            Travel wallet
          </Btn>
          <Btn icon={Download} onClick={() => show("offline")}>
            {isMacApp || isDrop
              ? "AirDrop & offline access"
              : isPhone || isHome
                ? "Mac sync & offline access"
                : "Offline app & downloads"}
          </Btn>
          <Btn icon={Layers} onClick={() => show("tools")}>
            Travel tools
          </Btn>
          {!isPersonal && (
            <Btn icon={Users} onClick={() => show("vault")}>
              Account & sync
            </Btn>
          )}
          <Btn icon={Settings} onClick={() => show("settings")}>
            Settings
          </Btn>
        </div>
      );
    case "people":
      return (
        <Form
          submit={(f: FormData) =>
            edit((t: Trip) => {
              for (let a of t.members) {
                let name = field(f, a.id);
                t.todos.forEach((y) => {
                  if (y.who === a.name) y.who = name;
                });
                a.name = name;
              }
              if (field(f, "new"))
                t.members.push({ name: field(f, "new"), id: uid() });
            })
          }
        >
          <p>
            Names for expenses, tasks and local polls. Adding a name doesn’t
            send an invitation.
          </p>
          {t.members.map((a: any, i: number) => (
            <Field
              key={a.id}
              name={a.id}
              label={"Traveler " + (i + 1)}
              required
              value={a.name}
            />
          ))}
          <Field name="new" label="Add a traveler" placeholder="Name" />
        </Form>
      );
    case "settings":
      return (
        <div className="stack">
          <div className="tabs">
            {["light", "dark"].map((v) => (
              <button
                className={v === c.theme ? "sel" : ""}
                key={v}
                onClick={() => c.setTheme(v)}
              >
                {v === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={c.compact}
              onChange={() => c.setCompact(!c.compact)}
            />
            Compact itinerary
          </label>
          <Btn icon={Pencil} onClick={() => show("trip", { existing: true })}>
            Trip, dates & time zone
          </Btn>
          {!isPersonal && (
            <Btn icon={Users} onClick={() => show("vault")}>
              Account & sync
            </Btn>
          )}
          {!isHome && (
            <Btn icon={CloudCheck} onClick={() => show("connections")}>
              Service connections
            </Btn>
          )}
          <Btn icon={CloudCheck} onClick={() => show("offline")}>
            Check offline access
          </Btn>
          <Btn icon={Download} onClick={() => show("share")}>
            Back up trip
          </Btn>
          <p>
            {isHome
              ? "Trips and documents are saved on this device. Clearing website data can remove unsynced edits."
              : isPhone
                ? "Trips and documents are stored on this iPhone."
                : isMacApp
                  ? "Trips and documents stay under Application Support → Wayfare Personal."
                  : "Trips are stored in this browser. Clearing site data can erase them."}{" "}
            Online map tiles, search, street routes and directions use
            third-party services. Use personal backups for transfers.
          </p>
          <small>
            Wayfare · Map data © OpenStreetMap contributors · OpenFreeMap ·
            OpenMapTiles · Photon · OSRM · Photos from Unsplash
          </small>
        </div>
      );
    case "days":
      return (
        <div className="stack">
          <button className="primary" onClick={append}>
            <Plus />
            Add day
          </button>
          <small>
            Reordering moves all stops to the new day. Booking dates stay
            unchanged.
          </small>
          {t.days.map((a: any, i: number) => (
            <div className="row" key={a.id}>
              <button className="grow start" onClick={() => openDay(i)}>
                Day {i + 1} · {a.title || dateText(dateOf(t, i))}
              </button>
              {[-1, 1].map((k) => (
                <button
                  key={k}
                  title={k === 1 ? "Move down" : "Move up"}
                  disabled={!t.days[i + k]}
                  className="icon"
                  onClick={() => {
                    if (!confirm("Move this day, including fixed stops?"))
                      return;
                    edit((x: Trip) =>
                      x.days.splice(i + k, 0, ...x.days.splice(i, 1)),
                    );
                    openDay(i + k);
                  }}
                >
                  {k === 1 ? <ChevronDown /> : <ChevronUp />}
                </button>
              ))}
            </div>
          ))}
        </div>
      );
    case "day":
      return (
        <Form
          submit={(f: FormData) =>
            edit((_: Trip, b: any) =>
              Object.assign(b, {
                title: field(f, "title"),
                note: field(f, "note"),
                depart: field(f, "depart"),
                buffer: +field(f, "buffer"),
                color: field(f, "color"),
              }),
            )
          }
        >
          <div className="fields">
            <button
              type="button"
              className="secondary"
              onClick={() => show("add")}
            >
              <Plus />
              Add a stop
            </button>
            <button type="button" className="secondary" onClick={append}>
              Add day
            </button>
          </div>
          <Field name="title" label="Day title" value={d.title} />
          <div className="fields">
            <Field
              name="depart"
              label="Day starts"
              type="time"
              required
              value={d.depart}
            />
            <Field
              name="buffer"
              label="Buffer per leg (min)"
              type="number"
              min="0"
              max="720"
              required
              value={d.buffer}
            />
          </div>
          <Field
            label="Pin color"
            name="color"
            type="color"
            value={
              d.color ||
              ["#ec5036", "#6557cc", "#008875", "#b06a08", "#2681bf"][day % 5]
            }
          />
          <Field label="Day notes" name="note" multiline value={d.note} />
          <Btn icon={Calendar} onClick={() => show("days")}>
            Manage all days
          </Btn>
        </Form>
      );
    case "stopmenu": {
      let v = venue(t, s);
      return (
        <div className="stack">
          <h3>{v.name}</h3>
          <Btn icon={Pencil} onClick={() => show("visit", { index: m.index })}>
            Edit or move stop
          </Btn>
          <Btn
            icon={Check}
            onClick={() =>
              edit((_: any, d: any) => (d.stops[m.index].visited = !s.visited))
            }
          >
            {s.visited ? "Mark unvisited" : "Mark visited"}
          </Btn>
          <Btn
            icon={Bookmark}
            onClick={() => show("visit", { p: v, add: true, save: true })}
          >
            Save to a list
          </Btn>
          <a className="secondary" href={urlFor(v)} target="_blank">
            Get directions ↗
          </a>
          <Form
            cta="Copy stop"
            submit={(f: FormData) =>
              edit((x: Trip) =>
                x.days[+field(f, "day")].stops.push({
                  ...s,
                  id: uid(),
                  booking: undefined,
                  visited: false,
                }),
              )
            }
          >
            <Field
              name="day"
              value={day}
              label="Duplicate on"
              options={optionsDays(t)}
            />
          </Form>
          <button
            className="danger"
            onClick={() =>
              edit(
                (_: Trip, d: any) => d.stops.splice(m.index, 1),
                "Removed · Undo available",
              )
            }
          >
            <Trash2 />
            Remove stop
          </button>
        </div>
      );
    }

    case "budget":
      return (
        <Form
          submit={(f: FormData) =>
            edit((x: Trip) => (x.budget = +field(f, "budget")))
          }
        >
          <Field
            type="number"
            name="budget"
            min="0"
            step="any"
            label={"Target in " + t.currency}
            required
            value={t.budget}
          />
        </Form>
      );
    case "task":
      return (
        <Form
          footer={remove("todos")}
          submit={(f: FormData) =>
            edit((a: Trip) => {
              let val = {
                id: x.id || uid(),
                name: field(f, "name"),
                list: field(f, "list"),
                due: field(f, "due"),
                who: field(f, "who"),
                done: f.has("done"),
              };
              if (x.id)
                Object.assign(
                  a.todos.find((y) => y.id === x.id),
                  val,
                );
              else a.todos.push(val);
            })
          }
        >
          <Field name="name" label="Task" required value={x.name} />
          <Field
            name="list"
            label="List"
            required
            value={x.list || "Before departure"}
          />
          <div className="fields">
            <Field
              name="who"
              label="Assigned to"
              options={["", ...t.members.map((a: any) => a.name)]}
              value={x.who}
            />
            <Field name="due" type="date" label="Due" value={x.due} />
          </div>
          <label className="check">
            <input type="checkbox" name="done" defaultChecked={x.done} />
            Done
          </label>
        </Form>
      );
    case "pack":
      return (
        <Form
          cta="Add to Packing"
          submit={(f: FormData) =>
            edit((a: Trip) => {
              for (let name of field(f, "items")
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean))
                if (
                  !a.todos.some((x) => x.name === name && x.list === "Packing")
                )
                  a.todos.push({
                    id: uid(),
                    name,
                    done: false,
                    list: "Packing",
                    who: "",
                    due: "",
                  });
            })
          }
        >
          <Field
            label="Edit one item per line"
            multiline
            rows={10}
            name="items"
            value={[
              "Travel documents",
              "Wallet & cards",
              "Medication",
              "Toiletries",
              "Phone charger",
              "Power adapter",
              "Weather layers",
              "Walking shoes",
              "Water bottle",
              "Headphones",
            ].join("\n")}
          />
        </Form>
      );
    case "notes":
      return (
        <Form
          submit={(f: FormData) =>
            edit((t: Trip) => (t.notes = field(f, "note")))
          }
        >
          <Field
            label="Private notes"
            multiline
            rows={10}
            name="note"
            value={t.notes}
          />
        </Form>
      );
    case "journal":
      return (
        <Form
          footer={remove("journal")}
          submit={async (f: FormData) => {
            let files = await upload(f);
            edit((a: Trip) => {
              a.files.push(...files);
              a.journal = a.journal.filter((y) => y.id !== x.id);
              a.journal.unshift({
                id: x.id || uid(),
                date: field(f, "date"),
                name: field(f, "name"),
                note: field(f, "note"),
                files: [...(x.files || []), ...files.map((v) => v.id)],
              });
            });
          }}
        >
          <Field
            label="Title"
            name="name"
            value={x.name || m.place?.name}
            required
          />
          <Field
            name="date"
            label="Date"
            type="date"
            value={x.date || dateOf(t, day) || DT.now().toISODate()}
          />
          <Field label="Memory" name="note" multiline rows={5} value={x.note} />
          <Files c={c} ids={x.files || []} />
          <FilePicker />
        </Form>
      );
    case "poll":
      return x.id ? (
        <Form
          footer={remove("polls")}
          cta="Record vote"
          submit={(f: FormData) =>
            edit(
              (t: Trip) =>
                (t.polls.find((y) => y.id === x.id).votes[field(f, "by")] =
                  field(f, "vote")),
            )
          }
        >
          <h3>{x.name}</h3>
          {x.choices.map((v: string) => (
            <div className="row" key={v}>
              {v}
              <b>{Object.values(x.votes).filter((y) => y === v).length}</b>
            </div>
          ))}
          <Field
            name="by"
            label="Vote on behalf of"
            options={t.members.map((m: any) => [m.id, m.name])}
          />
          <Field name="vote" label="Choice" options={x.choices} />
        </Form>
      ) : (
        <Form
          submit={(f: FormData) => {
            let choices = [
              ...new Set(
                field(f, "options")
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              ),
            ];
            if (choices.length < 2) throw Error("Enter two or more choices");
            edit((t: Trip) =>
              t.polls.push({
                id: uid(),
                name: field(f, "name"),
                choices,
                votes: {},
              }),
            );
          }}
        >
          <p>Record tripmates’ votes together on this device.</p>
          <Field name="name" label="Question" required />
          <Field
            name="options"
            label="Choices, one per line"
            multiline
            required
          />
        </Form>
      );
    case "files":
      return (
        <Form
          submit={async (f: FormData) => {
            let files = await upload(f);
            if (!files.length) throw Error("Choose a file");
            edit((x: Trip) => x.files.push(...files));
          }}
        >
          <FilePicker />
        </Form>
      );
    case "offline":
      return (
        <div className="stack">
          {(isMacApp || isDrop) && <AirDropPanel c={c} />}
          {isHome && !isDrop && <HomeSync />}
          {isMacApp ? (
            <details className="options">
              <summary>Optional native iPhone app · Xcode only</summary>
              <Devices c={c} />
            </details>
          ) : (
            isPhone && <Devices c={c} />
          )}
          <TakeAway c={c} />
          <p>
            Offline maps include a world overview and central Paris. Use Map →
            Layers to jump to a city. Street coverage varies. Online searches,
            forecasts and directions require internet.
          </p>
          <OfflineCheck t={t} />
          <h3>{t.files.length} local files</h3>
          <Files c={c} />
          <Btn icon={Download} onClick={() => show("share")}>
            Export a portable copy
          </Btn>
        </div>
      );
    case "place":
      return (
        <div className="stack">
          {p.pic && <img className="wide" alt="" src={img(p.pic)} />}
          <h3>{p.name}</h3>
          <p>{p.address}</p>
          <small>
            {p.kind} · {p.zone || t.zone} {p.opens} {p.closes}
          </small>
          <p>{p.memo}</p>
          {/^https:\/\//i.test(p.url || "") && (
            <a className="text" target="_blank" rel="noreferrer" href={p.url}>
              Open source ↗
            </a>
          )}
          <button className="primary" onClick={() => c.add(p)}>
            Add to itinerary
          </button>
          <button
            className="secondary"
            onClick={() => show("visit", { p, add: true, save: true })}
          >
            Edit & save to a list
          </button>
          <a className="text" href={urlFor(p)} target="_blank">
            Directions ↗
          </a>
        </div>
      );
    case "list":
      return (
        <Form
          footer={
            list &&
            t.lists.length > 1 && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  edit(
                    (a: Trip) =>
                      (a.lists = a.lists.filter((y) => y.id !== list.id)),
                  )
                }
              >
                Delete list
              </button>
            )
          }
          submit={(f: FormData) =>
            edit((a: Trip) => {
              let title = field(f, "title");
              if (list) a.lists.find((v) => v.id === list.id)!.title = title;
              else a.lists.push({ title, ids: [], id: uid() });
            })
          }
        >
          <Field label="List name" name="title" required value={list?.title} />
        </Form>
      );
    case "discover":
      return <Discover c={c} />;
    case "clip":
      return <Clip c={c} />;
    case "import":
      return <MapImport c={c} />;
    case "guides":
      return (
        <div className="stack">
          <p>
            Save a small starter list, then choose Plan from list to fit it into
            your trip.
          </p>
          {["Paris", "New York", "London", "Rome", "Tokyo"].map((title, i) => {
            let group = i
              ? paris.slice(18 + 2 * i, 20 + 2 * i)
              : paris.slice(0, 20);
            return (
              <Btn
                key={title}
                icon={Bookmark}
                onClick={() => {
                  edit((t: Trip) =>
                    t.lists.push({
                      id: uid(),
                      title,
                      ids: group.map((p) => addVenue(t, structuredClone(p)).id),
                    }),
                  );
                  go("Saved");
                }}
              >
                {title}
                <small>{group.map((v) => v.name).join(" · ")}</small>
              </Btn>
            );
          })}
        </div>
      );
    default:
      return <p>Choose an action from the trip menu.</p>;
  }
}

function Weather({ c }: any) {
  let { t, day, rows } = c,
    [msg, setMsg] = useState(""),
    [forecast, show] = useState<any[]>([]),
    [fahrenheit, toggle] = useState(false);
  const p =
    rows.map((r: any) => r.p).find((v: Venue) => v.lat != null) ||
    scheduleCards(t, day).flatMap(pointsFor).at(-1) ||
    t.places.find((v: Venue) => v.lat != null);
  const coords = p ? [p.lat, p.lng] : t.home;
  const load = async () => {
    if (!coords)
      return setMsg("Choose a city in trip settings or add a map pin first.");
    setMsg("Checking forecast…");
    try {
      let url =
        "https://api.open-meteo.com/v1/forecast?latitude=" +
        coords[0].toFixed(2) +
        "&longitude=" +
        coords[1].toFixed(2) +
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7";
      let r = await fetch(url, { signal: AbortSignal.timeout(8500) }),
        data = await r.json(),
        d = data.daily;
      show(
        d.time.map((day: string, i: number) => ({
          day,
          hi: d.temperature_2m_max[i],
          lo: d.temperature_2m_min[i],
          rain: d.precipitation_probability_max[i],
        })),
      );
      setMsg(
        "Next 7 days near " +
          (p?.name || t.destination) +
          " · " +
          data.timezone,
      );
    } catch {
      setMsg("Forecast unavailable. Check your connection and try again.");
    }
  };
  const temp = (v: number) =>
    v == null ? "—" : Math.round(fahrenheit ? v * 1.8 + 32 : v) + "°";
  return (
    <details className="options">
      <summary>Local weather</summary>
      <div className="stack">
        <small>
          Send an approximate location to{" "}
          <a className="text" href="https://open-meteo.com/" target="_blank">
            Open-Meteo
          </a>{" "}
          for the next seven days. Future trips outside that window won’t have a
          forecast yet.
        </small>
        <div className="row">
          <button className="soft" onClick={load}>
            Check forecast
          </button>
          <button className="text" onClick={() => toggle(!fahrenheit)}>
            {fahrenheit ? "Show °C" : "Show °F"}
          </button>
        </div>
        {msg && <p>{msg}</p>}
        {forecast.map((x) => (
          <div
            className={"row " + (dateOf(t, day) === x.day ? "info" : "")}
            key={x.day}
          >
            <b>{dateText(x.day, "EEE, MMM d")}</b>
            <span>
              {temp(x.lo)} – {temp(x.hi)}
            </span>
            <small>Rain {x.rain ?? "—"}%</small>
          </div>
        ))}
      </div>
    </details>
  );
}
function TodayCard({ c }: any) {
  const { t, rows, day } = c,
    [now, setNow] = useState(DT.now());
  useEffect(() => {
    let id = setInterval(() => setNow(DT.now()), 30000);
    return () => clearInterval(id);
  }, []);
  let current = now.setZone(t.zone);
  if (current.toISODate() !== dateOf(t, day)) return null;
  let minute = current.diff(current.startOf("day"), "minutes").minutes;
  let r = rows.find((v: any) => !v.s.visited && v.end > minute);
  const upcoming = scheduleCards(t, day)
    .flatMap((b) =>
      [false, true]
        .filter((end) => (end ? b.finish : b.time))
        .map((end) => ({ b, end, at: instant(b, end) })),
    )
    .filter((e) => e.at >= current && e.at.toISODate() === dateOf(t, day))
    .sort((a, b) => +a.at - +b.at)[0];
  if (
    upcoming &&
    (!r || +upcoming.at < +current.startOf("day").plus({ minutes: r.begin }))
  ) {
    const { b, end, at } = upcoming;
    return (
      <button className="story" onClick={() => c.show("reservation", { x: b })}>
        <small>Up next · {at.toFormat("h:mm a ZZZZ")}</small>
        <b>{b.name}</b>
        <span>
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
                : "Departure"}{" "}
          in {span(Math.ceil(at.diff(current, "minutes").minutes))}
        </span>
      </button>
    );
  }
  if (!r)
    return <div className="info">No more timed stops scheduled today.</div>;
  let left = Math.floor(
    r.begin - (r.l?.min || 0) - (r.l ? t.days[day].buffer : 0) - minute,
  );
  return (
    <div className="story">
      <small>
        {r.begin <= minute ? "Scheduled now" : "Up next"} · {r.time}
      </small>
      <h3>{r.p.name}</h3>
      <p>
        {r.error ||
          (r.begin <= minute
            ? "Ends at " + r.finish
            : left <= 0
              ? "Time to leave"
              : "Leave in " + span(left) + (r.l?.est ? " · estimate" : ""))}
      </p>
      <a className="text" href={urlFor(r.p)} target="_blank">
        Get directions ↗
      </a>
    </div>
  );
}
function GeoExport({ c, i }: any) {
  let t: Trip = c.t;
  let days = t.days
    .map((d, k) => ({
      k,
      points: [
        ...scheduleCards(t, k)
          .filter((b) => b.date === dateOf(t, k))
          .flatMap(pointsFor),
        ...d.stops.map((s) => venue(t, s)).filter((p) => p.lat != null),
      ],
    }))
    .filter((x) => i === -1 || x.k === i);
  let pts = days.flatMap((d) => d.points);
  if (!pts.length) return null;
  const gpx = () =>
    download(
      '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Wayfare" xmlns="http://www.topografix.com/GPX/1/1">' +
        days
          .filter((d) => d.points.length)
          .map(
            (d) =>
              "<rte><name>Day " +
              (d.k + 1) +
              "</name>" +
              d.points
                .map(
                  (p) =>
                    '<rtept lat="' +
                    p.lat +
                    '" lon="' +
                    p.lng +
                    '"><name>' +
                    esc(p.name) +
                    "</name></rtept>",
                )
                .join("") +
              "</rte>",
          )
          .join("") +
        "</gpx>",
      "Stops.gpx",
      "application/gpx+xml",
    );
  const kml = () =>
    download(
      '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>' +
        days
          .map(
            (d) =>
              "<Folder><name>Day " +
              (d.k + 1) +
              "</name>" +
              d.points
                .map(
                  (p) =>
                    "<Placemark><name>" +
                    esc(p.name) +
                    "</name><Point><coordinates>" +
                    p.lng +
                    "," +
                    p.lat +
                    ",0</coordinates></Point></Placemark>",
                )
                .join("") +
              "</Folder>",
          )
          .join("") +
        "</Document></kml>",
      "Stops.kml",
      "application/vnd.google-earth.kml+xml",
    );
  return (
    <details className="options">
      <summary>Map exports · {pts.length} pins</summary>
      <p>
        Includes stop names and exact coordinates for the selected days. Stops
        without a pin are skipped.
      </p>
      <div className="fields">
        <button className="secondary" onClick={gpx}>
          GPX routes
        </button>
        <button className="secondary" onClick={kml}>
          KML pins
        </button>
      </div>
    </details>
  );
}
