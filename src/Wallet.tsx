import { pocket } from "./pocket";
import { get } from "./local";
import React, { useState } from "react";
import {
  Download,
  Plane,
  Clipboard,
  Eye,
  EyeOff,
  AlertTriangle,
  FileCheck,
  ChevronRight,
  Bookmark,
  WifiOff,
  Check,
  ShoppingBag,
  Compass,
  Laptop,
} from "lucide-react";
import { uid, type Trip, dateOf, dateText, money } from "./domain";
import { Files, Field, Form } from "./panels";
import { when, route, issues } from "./travel";
import { download, pack, backup } from "./io";
import {
  encodeBlob,
  requestInstall,
  isMacApp,
  isDrop,
  isHome,
  isPhone,
  isPortable,
  isPersonal,
} from "./local";
import { native } from "./device";
import "./wallet.css";

export function WalletButton({ c }: any) {
  return (
    <button
      className={isPhone || isHome ? "carry iosSync" : "carry"}
      title="Offline app & downloads"
      aria-label="Offline app & downloads"
      onClick={() => c.show("offline")}
    >
      <Download size={16} />
      <span>Offline</span>
    </button>
  );
}

export async function portableTrip(t: Trip) {
  const script = document.head.querySelector<HTMLScriptElement>(
    'script[type="module"]:not([src])',
  );
  const styles = Array.from(document.head.querySelectorAll("style")).filter(
    (el) => el.textContent?.includes(".way-pouch"),
  );
  if (!script || styles.length !== 1)
    throw Error("Use the built app for an offline copy.");
  const bytes = await pack(t);
  if (bytes.length > 90e6)
    throw Error(
      "This trip is too large for a single HTML file. Use the ZIP backup instead.",
    );
  const value = await encodeBlob(new Blob([bytes.slice()]));
  const head =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><title>Wayfare · Offline</title>';
  const data =
    '<script id="wayfare-archive" type="application/octet-stream" data-snapshot="' +
    uid() +
    '">' +
    value +
    "</script>";
  const source =
    head +
    data +
    styles[0].outerHTML +
    script.outerHTML +
    '</head><body style="margin:0"><div id="root"></div></body></html>';
  download(
    source,
    "Wayfare - " + t.name.replace(/[\\/:]/g, "-") + ".html",
    "text/html",
  );
}

export function TakeAway({ c }: any) {
  const [busy, set] = useState(false),
    [message, say] = useState("");
  async function save(doSave: any) {
    set(true);
    say("");
    try {
      await doSave(c.t);
    } catch (e: any) {
      say(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <div className="way-pouch">
      <div className="wallet-heading">
        <Laptop />
        <span>
          <strong>
            {isHome
              ? "Offline downloads"
              : isPhone
                ? "Wayfare for iPhone"
                : isMacApp
                  ? "Wayfare for Mac"
                  : isPortable
                    ? "Your offline copy"
                    : "Keep this trip offline"}
          </strong>
          <small>
            {c.t.name} · {c.t.days.length} days · {c.t.files.length} files
          </small>
        </span>
      </div>
      <p>
        {isHome
          ? "Save a separate ZIP in Files to keep your trip if browser data is cleared."
          : isPhone
            ? "Trips and receipts are stored on your iPhone. Use the share sheet to save a backup in Files."
            : isMacApp
              ? "Edits are saved on this Mac. Send updates with AirDrop or export a separate backup."
              : isPortable
                ? "Changes stay in this browser. Download an updated copy to take your edits elsewhere."
                : "Make a self-contained copy to open in Chrome without Wi-Fi or a server."}
      </p>
      <button
        className="primary"
        disabled={busy}
        onClick={() => save(portableTrip)}
      >
        <Download />
        {busy ? "Preparing…" : "Download offline app with this trip"}
      </button>
      <button
        className="secondary"
        disabled={busy}
        onClick={() => save(backup)}
      >
        Save trip backup (.zip)
      </button>
      <button
        className="secondary"
        onClick={() =>
          download(pocket(c.t), "Wayfare Pocket.html", "text/html")
        }
      >
        Save phone reference (.html)
      </button>
      <small>
        Keep all copies private. The phone reference includes notes and
        confirmation codes. The full app and ZIP also include your attachments.
        Each copy saves changes separately.
      </small>
      {!native &&
        !isHome &&
        location.protocol !== "file:" &&
        !matchMedia("(display-mode: standalone)").matches && (
          <button
            className="text"
            onClick={() => {
              if (!requestInstall())
                say(
                  "Use Chrome’s menu → Cast, save and share → Install page as app. If already installed, open Wayfare from Applications.",
                );
            }}
          >
            Install as a Chrome app ↗
          </button>
        )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function WalletView({ c }: any) {
  const t: Trip = c.t;
  const [tab, select] = useState("Bookings"),
    [shown, show] = useState(false),
    [q, type] = useState("");
  const [copied, mark] = useState("");
  const [query, setQuery] = useState(""),
    [index, indexFiles] = useState<Record<string, string>>({});
  React.useEffect(() => {
    if (tab !== "Files") return;
    let live = true;
    Promise.all(
      t.files
        .filter((f) => f.type === "text/plain" && f.size < 2e6)
        .map(
          async (f) =>
            [
              f.id,
              ((await (await get("file:" + f.id))?.text()) || "").toLowerCase(),
            ] as const,
        ),
    )
      .then((x) => {
        if (live) indexFiles(Object.fromEntries(x));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [tab]);
  const matches = t.files
    .filter((f) =>
      (f.name.toLowerCase() + " " + (index[f.id] || "")).includes(
        query.toLowerCase().trim(),
      ),
    )
    .map((x) => x.id);
  const ordered = t.bookings
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const relevant = ordered.filter((b) =>
    [
      b.name,
      b.ref,
      b.number,
      b.type,
      b.location,
      b.address,
      route(b),
      b.date,
      b.note,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const warnings = issues(t);
  return (
    <div className="stack">
      <div className="wallet-heading">
        <FileCheck />
        <span>
          <b>{t.name}</b>
          <small>
            {ordered.length} bookings · {t.files.length} documents
          </small>
        </span>
        <button
          className="icon"
          title="Offline access"
          onClick={() => c.show("offline")}
        >
          <Download />
        </button>
      </div>
      {(isHome || isMacApp) && (
        <button className="secondary" onClick={() => c.show("offline")}>
          {isDrop || isMacApp
            ? "AirDrop & offline access"
            : "Mac sync & offline access"}
        </button>
      )}
      {isPhone && (
        <button className="secondary" onClick={() => c.show("offline")}>
          Mac sync, passes & reminders
        </button>
      )}
      <div className="tabs scroll">
        {["Bookings", "Files", "Notes", "Español"].map((v) => (
          <button
            key={v}
            className={v === tab ? "sel" : ""}
            onClick={() => select(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === "Bookings" && (
        <>
          {!!warnings.length && (
            <details className="options">
              <summary>{warnings.length} travel checks</summary>
              {warnings.map((w, i) => (
                <p key={i}>
                  {dateText(w.date, "MMM d")} · {w.text}
                </p>
              ))}
            </details>
          )}
          <input
            placeholder="Search flights, stays, codes or places"
            aria-label="Search wallet"
            value={q}
            onChange={(e) => type(e.target.value)}
          />
          <button className="text" onClick={() => show(!shown)}>
            {shown ? <EyeOff /> : <Eye />}
            {shown ? "Hide codes" : "Reveal confirmation codes"}
          </button>
          {relevant.map((b) => (
            <div className="wallet-card" key={b.id}>
              <button
                className="row"
                onClick={() => c.show("reservation", { x: b })}
              >
                <span className="grow">
                  <small>
                    {dateText(b.date, "EEE, MMM d")}
                    {b.end && b.date !== b.end
                      ? " – " + dateText(b.end, "MMM d")
                      : ""}{" "}
                    · {b.type}
                  </small>
                  <b>{b.name}</b>
                  {route(b) && <small>{route(b)}</small>}
                  {when(b) && <span>{when(b)}</span>}
                </span>
                <ChevronRight />
              </button>
              <div className="row">
                <code>{b.ref ? (shown ? b.ref : "••••••") : "No code"}</code>
                {b.files.length > 0 && (
                  <button
                    className="text"
                    onClick={() => {
                      const f = t.files.find((x) => x.id === b.files[0]);
                      if (f?.type === "text/plain") c.show("preview", { x: f });
                      else c.show("reservation", { x: b });
                    }}
                  >
                    Document
                  </button>
                )}
                {b.ref && (
                  <button
                    className="text"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(b.ref);
                        mark(b.id);
                        setTimeout(() => mark(""), 2200);
                      } catch {
                        show(true);
                      }
                    }}
                  >
                    {copied === b.id ? <Check /> : <Clipboard />}
                    {copied === b.id ? "Copied" : "Copy code"}
                  </button>
                )}
              </div>
            </div>
          ))}
          {!relevant.length && <p>No matching reservations.</p>}
          <button className="secondary" onClick={() => c.show("booking")}>
            Add reservation
          </button>
        </>
      )}
      {tab === "Files" && (
        <>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search file names and text receipts"
            aria-label="Search wallet files"
          />
          {!matches.length && <small>No matching documents.</small>}
          <Files c={c} ids={matches} />
          <button className="secondary" onClick={() => c.show("files")}>
            Add documents
          </button>
        </>
      )}
      {tab === "Notes" && (
        <>
          {t.notes && (
            <div className="story">
              <b>Trip notes</b>
              <p style={{ whiteSpace: "pre-wrap" }}>{t.notes}</p>
            </div>
          )}
          {t.days.map(
            (d, i) =>
              d.note && (
                <div className="story" key={d.id}>
                  <b>
                    Day {i + 1} · {d.title}
                  </b>
                  <p style={{ whiteSpace: "pre-wrap" }}>{d.note}</p>
                </div>
              ),
          )}
          {t.wallet?.map((v) => (
            <div className="story" key={v.id}>
              <b>{v.name}</b>
              <p style={{ whiteSpace: "pre-wrap" }}>{v.value}</p>
              <button
                className="text"
                onClick={() =>
                  c.edit(
                    (a: Trip) =>
                      (a.wallet = a.wallet!.filter((x) => x.id !== v.id)),
                  )
                }
              >
                Remove note
              </button>
            </div>
          ))}
          <Form
            cta="Save to wallet"
            submit={(f: FormData) =>
              c.edit((a: Trip) =>
                (a.wallet ??= []).push({
                  id: uid(),
                  name: String(f.get("name")),
                  value: String(f.get("value")),
                }),
              )
            }
          >
            <Field
              label="Quick note"
              name="name"
              required
              placeholder="Driver, meeting point or local contact"
            />
            <Field name="value" label="Details" multiline required />
            <small>
              Saved in plain text. Avoid identity numbers, passwords or card
              details.
            </small>
          </Form>
        </>
      )}
      {tab === "Español" && (
        <>
          <small>Tap an English phrase to show it in Spanish.</small>
          {[
            [
              "Where is the boarding gate?",
              "¿Dónde está la puerta de embarque?",
            ],
            ["Where can I collect my luggage?", "¿Dónde recojo mi equipaje?"],
            ["I have a reservation.", "Tengo una reserva."],
            [
              "Could you take me to this address?",
              "¿Me puede llevar a esta dirección?",
            ],
            [
              "Where do I return the rental car?",
              "¿Dónde devuelvo el auto alquilado?",
            ],
            ["What time does the train leave?", "¿A qué hora sale el tren?"],
            ["How much is it in soles?", "¿Cuánto cuesta en soles?"],
            ["Can I pay by card?", "¿Puedo pagar con tarjeta?"],
            ["Can I have a receipt?", "¿Me puede dar una boleta?"],
            ["Can you repeat that slowly?", "¿Puede repetirlo más despacio?"],
            ["I need help.", "Necesito ayuda."],
            ["Please call an ambulance.", "Por favor, llame a una ambulancia."],
          ].map(([en, es]) => (
            <details className="options" key={en}>
              <summary>{en}</summary>
              <h2 lang="es">{es}</h2>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
