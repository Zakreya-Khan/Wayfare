import { isPersonal } from "./local";
import { Reuse, Journeys, Directions } from "./Reuse";
import { MailPicker } from "./MailPicker";
import { Connections, Reminders } from "./TravelExtras";
import React, { useState, useEffect } from "react";
import {
  Globe,
  Cloud,
  Camera,
  NotebookText,
  Users,
  ReceiptText,
  ChevronRight,
  ArrowRight,
  MapPinned,
  WandSparkles,
  Route,
  Search,
  Download,
  Plane,
  Car,
  Link,
  TriangleAlert,
} from "lucide-react";
import { get } from "./local";
import PostalMime from "postal-mime";
import { Field, Form, Files } from "./panels";
import { service } from "./TravelUI";
import { pack, restore, pretty, esc, download, urlFor } from "./io";
import {
  schedule,
  visit,
  dateOf,
  dateText,
  uid,
  ledger,
  money,
  distance,
  venue,
  type Trip,
  type Venue,
} from "./domain";
import { parseEmail, issues, when, projected, scheduleCards } from "./travel";
const val = (f: FormData, key: string) => String(f.get(key) || "").trim();
const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    let r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
const blob = (s: string) =>
  new File([Uint8Array.from(atob(s), (i) => i.charCodeAt(0))], "trip.zip");
function Account({ c }: any) {
  let [state, load] = useState<any>({}),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [register, mode] = useState(false);
  const t: Trip = c.t,
    server = /^https?:$/.test(location.protocol),
    key = "wayfare-sync:" + t.id;
  const synced = JSON.parse(localStorage.getItem(key) || "null");
  const exec = async (action: string, data: any = {}) => {
    lock(true);
    say("");
    try {
      if (action === "create" || action === "push") {
        let bytes = await pack(t);
        if (bytes.length > 20e6)
          throw Error("Over 20 MB. Use private backup instead.");
        data.payload = await base64(new Blob([bytes.slice()]));
        data.title = t.name;
      }
      let r = await service("vault", { action, ...data });
      if (action === "pull") {
        let copy = await restore(blob(r.payload));
        if (!copy) throw Error("Missing trip");
        localStorage.setItem(
          "wayfare-sync:" + copy.id,
          JSON.stringify({ id: data.id, rev: r.rev }),
        );
        c.switchTrip(copy);
        return;
      }
      if (r.saved) {
        localStorage.setItem(key, JSON.stringify(r.saved));
        say("Version " + r.saved.rev + " saved");
      }
      load(r);
    } catch (e: any) {
      say(e.message);
    } finally {
      lock(false);
    }
  };
  useEffect(() => {
    if (server) exec("list");
  }, []);
  useEffect(() => {
    if (!state.user || busy) return;
    let timer = setInterval(
      () =>
        service("vault", { action: "list" })
          .then(load)
          .catch(() => {}),
      18000,
    );
    return () => clearInterval(timer);
  }, [busy, state.user]);
  if (!server)
    return (
      <p>
        Open the local server using Start Wayfare.command for account access.
        Use Share to back up this browser’s trips first.
      </p>
    );
  return (
    <div className="stack">
      <p>
        Server copies include private notes, documents and booking codes.
        Accounts are separate from browser storage. Signing out leaves local
        trips on this device.
      </p>
      {msg && <p className="info">{msg}</p>}
      {!state.user ? (
        <>
          <div className="tabs">
            {["Sign in", "Register"].map((v, i) => (
              <button
                key={v}
                onClick={() => mode(!!i)}
                className={!!i === register ? "sel" : ""}
              >
                {v}
              </button>
            ))}
          </div>
          <Form
            key={String(register)}
            cta={register ? "Create account" : "Sign in"}
            submit={(f: FormData) =>
              exec(register ? "register" : "login", {
                name: val(f, "name"),
                password: f.get("password"),
                invite: val(f, "invite"),
              })
            }
          >
            <Field
              label="Username"
              name="name"
              minLength={3}
              maxLength={48}
              autoComplete="username"
              required
            />
            <Field
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              label="Passphrase · 12 characters or more"
              minLength={12}
              maxLength={256}
              required
            />
            {register && location.protocol === "https:" && (
              <Field
                name="invite"
                type="password"
                label="Server invitation code"
              />
            )}
          </Form>
        </>
      ) : (
        <>
          <div className="row">
            <strong>{state.user}</strong>
            <button className="text" onClick={() => exec("logout")}>
              Sign out
            </button>
          </div>
          <details className="options">
            <summary>Account deletion</summary>
            <p>
              Deleting your account removes all server copies you own and
              revokes their access for others. Copies already saved to devices
              remain there.
            </p>
            <Form
              cta="Delete server account"
              submit={(f: FormData) => {
                if (
                  confirm(
                    "Permanently remove your server account and all owned versions?",
                  )
                )
                  return exec("deleteAccount", { password: f.get("password") });
              }}
            >
              <Field
                label="Confirm current passphrase"
                name="password"
                type="password"
                required
              />
            </Form>
          </details>
          <button
            className="primary"
            disabled={busy}
            onClick={() => exec("create")}
          >
            Save {t.name} as a new server copy
          </button>
          <small>
            Upload revisions explicitly. Opening a revision creates a separate
            local trip and preserves edits. The ten newest revisions are
            retained.
          </small>
          {state.docs.map((x: any) => (
            <div className="story" key={x.id}>
              <h3>{x.title}</h3>
              <small>
                {x.role} · v{x.rev} · Owner {x.owner}
              </small>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => exec("pull", { id: x.id })}
              >
                Open latest as copy
              </button>
              {synced?.id === x.id &&
                x.role !== "reader" &&
                (synced.rev === x.rev ? (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      exec("push", { id: x.id, version: synced.rev })
                    }
                  >
                    Save changes to this version
                  </button>
                ) : (
                  <p className="warning">
                    Newer changes exist. Open latest as a copy to compare.
                  </p>
                ))}
              <details>
                <summary>Version history</summary>
                {x.history.map((v: any) => (
                  <button
                    className="linebtn"
                    key={v.rev}
                    onClick={() => exec("pull", { id: x.id, version: v.rev })}
                  >
                    Open v{v.rev} · {v.author} ·{" "}
                    {new Date(v.stamp).toLocaleString()}
                  </button>
                ))}
              </details>
              {x.role === "owner" && (
                <details className="options">
                  <summary>Manage access</summary>
                  <p>
                    Granted users can download the entire private trip and
                    previous versions. Revocation prevents new downloads. Use
                    the guest board for a limited snapshot.
                  </p>
                  <Form
                    cta="Grant access"
                    submit={(f: FormData) => {
                      let name = val(f, "name"),
                        role = val(f, "role");
                      if (
                        confirm(
                          "Give " +
                            name +
                            " " +
                            role +
                            " access to all versions, including receipts and booking codes?",
                        )
                      )
                        return exec("grant", { id: x.id, name, role });
                    }}
                  >
                    <Field label="Registered username" name="name" required />
                    <Field
                      name="role"
                      label="Permission"
                      options={["reader", "editor"]}
                    />
                  </Form>
                  {x.access.map((a: any) => (
                    <div key={a.user} className="row">
                      {a.user} · {a.role}
                      <button
                        className="text"
                        onClick={() =>
                          exec("revoke", { id: x.id, name: a.user })
                        }
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                  <button
                    className="danger"
                    onClick={() =>
                      confirm(
                        "Permanently delete all server versions of " +
                          x.title +
                          "?",
                      ) && exec("remove", { id: x.id })
                    }
                  >
                    Remove server copy
                  </button>
                </details>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function Inbox({ c }: any) {
  const [text, write] = useState(""),
    [msg, say] = useState(""),
    [busy, mark] = useState(false);
  const draft = parseEmail(text),
    same = c.t.bookings.filter((x: any) => draft.ref && x.ref === draft.ref);
  async function read(file?: File) {
    if (!file) return;
    mark(true);
    say("");
    try {
      if (file.size > 10e6) throw Error("Use a file under 10 MB.");
      if (/\.eml$/i.test(file.name)) {
        let m = await PostalMime.parse(await file.arrayBuffer());
        write(
          [m.subject, m.text || m.html?.replace(/<[^>]+>/g, " ")]
            .filter(Boolean)
            .join("\n"),
        );
        say("Review the message. Attach any original ticket separately.");
      } else if (/\.txt$/i.test(file.name)) write(await file.text());
      else {
        let r = await service("scan", { base64: await base64(file) });
        write(r.text);
        say("Read on this Mac. Check each recognized field before adding.");
      }
    } catch (e: any) {
      say(e.message);
    } finally {
      mark(false);
    }
  }
  return (
    <div className="stack">
      <p>
        Paste a confirmation or open an email file. The Mac server can also read
        a screenshot or the first 20 pages of a PDF.
      </p>
      <input
        type="file"
        accept=".eml,.txt,.pdf,.jpg,.jpeg,.png"
        onChange={(e) => read(e.target.files?.[0])}
      />
      {!isPersonal && <MailPicker write={write} />}
      {busy && <p>Reading document…</p>}
      {msg && <small>{msg}</small>}
      <textarea
        rows={6}
        value={text}
        onChange={(e) => write(e.target.value)}
        placeholder="Paste a booking email or receipt"
      />
      {text && (
        <>
          <div className="report">
            <h3>{draft.type} draft</h3>
            <b>{draft.name}</b>
            {draft.date} {draft.time} {draft.amount ? " · " + draft.amount : ""}
            <small>
              Amounts and currencies require review. Check times against the
              source.
            </small>
          </div>
          {!!same.length && (
            <p className="warning">
              Matching confirmation. Compare the existing booking before saving
              another.
            </p>
          )}
          {same.map((x: any) => (
            <button
              key={x.id}
              className="secondary"
              onClick={() =>
                c.show("booking", {
                  x: {
                    ...x,
                    note: (x.note || "") + "\n\nNew message to review\n" + text,
                  },
                })
              }
            >
              Review update to {x.name}
            </button>
          ))}
          <button
            className="primary"
            onClick={() => c.show("booking", { draft })}
          >
            Review new reservation
          </button>
          <button
            className="secondary"
            onClick={() =>
              c.show("expense", {
                draft: {
                  label: draft.name,
                  amount: draft.amount,
                  date: draft.date,
                },
              })
            }
          >
            Review expense only
          </button>
        </>
      )}
    </div>
  );
}
function Assistant({ c }: any) {
  let t: Trip = c.t,
    [answer, set] = useState(""),
    [q, ask] = useState(""),
    [busy, lock] = useState(false),
    warnings = issues(t);
  let facts = t.days.map((d, i) => ({
    date: dateOf(t, i),
    stops: schedule(t, d).map((r) => [r.time, r.p.name, r.finish]),
    reservations: scheduleCards(t, i).map((b) => [b.name, when(b)]),
  }));
  return (
    <div className="stack">
      <p>
        Local checks flag tight connections, unplanned nights and conflicts with
        paid visits.
      </p>
      {warnings.length ? (
        warnings.map((x, i) => (
          <button
            className="warning"
            key={i}
            onClick={() => {
              c.goDay(t.days.findIndex((_, j) => dateOf(t, j) === x.date));
              c.go("Itinerary");
              c.close();
            }}
          >
            {dateText(x.date, "MMM d")} · {x.text}
          </button>
        ))
      ) : (
        <p className="info">No booking conflicts detected by local checks.</p>
      )}
      <button className="secondary" onClick={() => c.show("optimize")}>
        Replan day {c.day + 1}
      </button>
      <button
        className="secondary"
        onClick={() => c.show("fill", { list: t.lists[0] })}
      >
        Suggest days for saved places
      </button>
      {!isPersonal && (
        <>
          <h3>Optional AI question</h3>
          <textarea
            value={q}
            placeholder="How could I simplify day 3?"
            onChange={(e) => ask(e.target.value)}
          />
          <details>
            <summary>Preview schedule sent with your question</summary>
            <pre className="docread">{JSON.stringify(facts, null, 2)}</pre>
          </details>
          <small>
            Only when you send, the configured Anthropic service receives the
            schedule above and your question. Leave sensitive details out of
            names and questions. Suggestions never edit the trip.
          </small>
          <button
            className="primary"
            disabled={!q.trim() || busy}
            onClick={async () => {
              lock(true);
              try {
                set(
                  (await service("assistant", { question: q, schedule: facts }))
                    .answer,
                );
              } catch (e: any) {
                set(e.message);
              } finally {
                lock(false);
              }
            }}
          >
            {busy ? "Checking…" : "Send to AI provider"}
          </button>
          {answer && (
            <div className="report">
              <p>{answer}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function RoadTrip({ c }: any) {
  let { t, d, rows } = c,
    [fuel, eff] = useState(8),
    [price, set] = useState(1.4),
    [tolls, toll] = useState(0),
    [range, limit] = useState(15);
  let km = rows.reduce((n: number, r: any) => n + (r.l?.km || 0), 0),
    unknown = rows.some((r: any) => r.l && !Number.isFinite(r.l.km));
  const a = rows[0]?.p,
    z = rows.at(-1)?.p;
  const stops = (t.places as Venue[])
    .filter((x) => !rows.some((r: any) => r.p.id === x.id))
    .map((p) => ({
      p,
      extra: Math.min(
        ...rows
          .slice(1)
          .map(
            (r: any, i: number) =>
              distance(rows[i].p, p) +
              distance(p, r.p) -
              distance(rows[i].p, r.p),
          )
          .filter(Number.isFinite),
      ),
    }))
    .filter((x) => x.extra <= range)
    .sort((r, s) => r.extra - s.extra);
  return (
    <div className="stack">
      <h3>
        {a?.name || "Choose a start"} → {z?.name || "Choose a destination"}
      </h3>
      <p>
        Day {c.day + 1}. Use first and last stops as endpoints. Check individual
        road routes and tolls before traveling.
      </p>
      <button className="secondary" onClick={() => c.show("add")}>
        Add a stop
      </button>
      {rows.length > 1 && (
        <>
          <button
            className="soft"
            onClick={() =>
              c.edit(
                (t: Trip, d: any) =>
                  d.stops.slice(1).forEach((s: any) => {
                    s.mode = "Drive";
                    delete s.manual;
                  }),
                "Day set to driving · Undo available",
              )
            }
          >
            Set legs to Drive and reset overrides
          </button>
          <div className="fields">
            {[
              [fuel, eff, "L / 100 km"],
              [price, set, t.currency + " per L"],
              [tolls, toll, "Tolls"],
            ].map(([v, fn, label]: any) => (
              <label key={label} className="field">
                {label}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={v}
                  onChange={(e) => fn(Math.max(0, +e.target.value))}
                />
              </label>
            ))}
          </div>
          <div className="info">
            {unknown
              ? "Some places need coordinates"
              : km.toFixed(1) +
                " km · " +
                money((km / 100) * fuel * price + tolls, t.currency) +
                " estimated for fuel and tolls"}
          </div>
          <label className="field">
            Extra distance up to {range} km
            <input
              type="range"
              min="1"
              max="100"
              value={range}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
          <small>
            Nearby places ranked by straight-line detour. Confirm actual road
            access.
          </small>
          {stops.map((x) => (
            <button className="item" key={x.p.id} onClick={() => c.add(x.p)}>
              {x.p.name} · +{x.extra.toFixed(1)} km
            </button>
          ))}
          <button className="primary" onClick={() => c.show("optimize")}>
            Review order
          </button>
        </>
      )}
    </div>
  );
}
function Team({ c }: any) {
  let { t, edit } = c;
  return (
    <div className="stack">
      <p>
        Day {c.day + 1} discussion · comments stay in the trip and are included
        in account versions. Names are self-reported.
      </p>
      <Form
        cta="Add comment"
        submit={(f: FormData) =>
          edit((a: Trip) => {
            (a.discussions ??= []).push({
              id: uid(),
              author: val(f, "author"),
              day: c.d.id,
              text: val(f, "text"),
              at: new Date().toISOString(),
              resolved: false,
            });
          })
        }
      >
        <Field
          name="author"
          label="Author"
          options={t.members.map((m: any) => m.name)}
        />
        <Field multiline label="Comment" name="text" required />
      </Form>
      {(t.discussions || []).map((x: any) => (
        <div className="report" key={x.id}>
          <b>
            {x.author} · Day {t.days.findIndex((d: any) => d.id === x.day) + 1}
          </b>
          <p>{x.text}</p>
          <button
            className="text"
            onClick={() =>
              edit(
                (a: Trip) =>
                  (a.discussions!.find((v) => v.id === x.id).resolved =
                    !x.resolved),
              )
            }
          >
            {x.resolved ? "Resolved · Reopen" : "Resolve"}
          </button>
        </div>
      ))}
      <button className="secondary" onClick={() => c.show("poll")}>
        Start a poll
      </button>
      <button className="secondary" onClick={() => c.show("people")}>
        Manage travelers
      </button>
    </div>
  );
}
function Publish({ c }: any) {
  const { t, modal } = c,
    mem = modal.kind === "memories",
    [ids, pick] = useState<string[]>([]),
    [html, set] = useState(""),
    [msg, say] = useState("");
  const list = mem ? t.journal : t.days;
  async function make() {
    try {
      let pieces = [];
      for (let [i, x] of list.entries()) {
        if (!ids.includes(x.id)) continue;
        if (mem) {
          let pics = "";
          for (let id of x.files) {
            let file = await get("file:" + id);
            if (
              file &&
              ["image/png", "image/jpeg", "image/webp"].includes(file.type)
            ) {
              const img = await createImageBitmap(file),
                canvas = document.createElement("canvas"),
                ratio = Math.min(1, 2400 / Math.max(img.width, img.height));
              canvas.width = Math.max(1, Math.round(img.width * ratio));
              canvas.height = Math.max(1, Math.round(img.height * ratio));
              const ctx = canvas.getContext("2d")!;
              ctx.fillStyle = "white";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              img.close();
              pics +=
                '<img alt="" src="' +
                canvas.toDataURL("image/jpeg", 0.9) +
                '">';
            } else throw Error("Check that all selected photos are available.");
          }
          pieces.push(
            "<article><small>" +
              esc(x.date) +
              "</small><h2>" +
              esc(x.name) +
              "</h2><p>" +
              esc(x.note) +
              "</p>" +
              pics +
              "</article>",
          );
        } else
          pieces.push(
            "<article><h2>Day " +
              (i + 1) +
              " · " +
              esc(x.title) +
              "</h2>" +
              x.stops
                .map((s: any) => {
                  let v = venue(t, s);
                  return (
                    "<p><b>" +
                    esc(v.name) +
                    "</b><br>" +
                    esc(v.address) +
                    ' <a target="_blank" rel="noreferrer" href="' +
                    esc(urlFor(v)) +
                    '">Map ↗</a></p>'
                  );
                })
                .join("") +
              "</article>",
          );
      }
      set(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' +
          esc(t.name) +
          "</title><style>body{margin:6% auto;padding:4%;font:16px/1.65 system-ui;max-width:720px;color:#192332}h1{font-size:40px}h2{color:#ba361f}p{white-space:pre-wrap}img{width:100%;border-radius:12px}article{break-inside:avoid;border-top:1px solid #ddd;padding:2%}</style><small>WAYFARE</small><h1>" +
          esc(t.name) +
          "</h1>" +
          pieces.join(""),
      );
    } catch (e: any) {
      say(e.message);
    }
  }
  return (
    <div className="stack">
      <p>
        {mem
          ? "Choose journal entries for a photo book. Photos are re-encoded to remove original metadata. Review images and captions for private details. Open the exported file to print or save as PDF."
          : "Choose days for a place guide. Includes stop names, addresses and directions. Reservations, visit notes and dates stay private."}
      </p>
      {list.map((x: any, i: number) => (
        <label className="check" key={x.id}>
          <input
            type="checkbox"
            onChange={(e) => {
              set("");
              pick(
                e.target.checked
                  ? [...ids, x.id]
                  : ids.filter((k) => k !== x.id),
              );
            }}
          />
          {mem
            ? x.name
            : "Day " +
              (i + 1) +
              " · " +
              x.title +
              " · " +
              x.stops.length +
              " stops"}
        </label>
      ))}
      {!list.length && (
        <button className="soft" onClick={() => c.show("journal")}>
          Add a journal entry
        </button>
      )}
      {msg && <p>{msg}</p>}
      <button className="secondary" disabled={!ids.length} onClick={make}>
        Preview selected content
      </button>
      {html && (
        <>
          <iframe
            sandbox=""
            style={{
              border: 0,
              width: "100%",
              height: 300,
              background: "white",
            }}
            srcDoc={html}
          />
          <button
            className="primary"
            onClick={() =>
              download(html, mem ? "Memories.html" : "Guide.html", "text/html")
            }
          >
            Save HTML
          </button>
        </>
      )}
    </div>
  );
}
export function Tools({ c }: any) {
  let k = c.modal.kind,
    Area = (
      {
        connections: Connections,
        reuse: Reuse,
        journeys: Journeys,
        navigate: Directions,
        reminders: Reminders,
        vault: Account,
        assist: Assistant,
        team: Team,
        routeLab: RoadTrip,
        guide: Publish,
        memories: Publish,
      } as any
    )[k];
  if (Area) return <Area c={c} />;
  return (
    <div className="stack">
      {[
        ["assist", "Trip assistant", WandSparkles],
        ["discover", "Discover nearby & compare weeks", Globe],
        ["clip", "Save a web link", Link],
        ["import", "Import CSV, GPX or KML", MapPinned],
        ["offline", "Check offline access", Download],
        ["inbox", "Import email, image or PDF", ReceiptText],
        ["prices", "Find fares & compare prices", Search],
        ["reminders", "Tickets & reminders", NotebookText],
        ["routeLab", "Road trip planner", Car],
        ["navigate", "Navigate the day", Route],
        ["reuse", "Reuse stops & packing", NotebookText],
        ["journeys", "Visited places map", MapPinned],
        ["team", "Group planning", Users],
        ["guide", "Create a place guide", Globe],
        ["memories", "Make a photo book", Camera],
        ["connections", "Service connections", Link],
        ["vault", "Account & sync", Cloud],
        ["share", "Share, export & back up", Download],
      ]
        .filter(
          ([id]) =>
            !isPersonal || !["vault", "connections"].includes(String(id)),
        )
        .map(([id, title, Icon]: any) => (
          <button className="linebtn" key={id} onClick={() => c.show(id)}>
            <Icon />
            <span>{title}</span>
            <ChevronRight />
          </button>
        ))}
    </div>
  );
}
