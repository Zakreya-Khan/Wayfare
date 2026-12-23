import React, { useEffect, useState, useRef } from "react";
import {
  Smartphone,
  Laptop,
  RefreshCw,
  ShieldCheck,
  Wallet,
  Bell,
  Plane,
} from "lucide-react";
import { host, isApple, isPhone, encodeBlob } from "./local";
import { reminders } from "./alerts";
import { applyStatus, flightFields, local } from "./travel";
import { service } from "./TravelUI";
import "./devices.css";

function schedule(trips: any[], mins: number) {
  return host("alerts", {
    minutes: String(mins),
    value: JSON.stringify(reminders(trips, mins)),
  });
}
export function usePersonalDevices(
  db: any,
  modal: any,
  status: string,
  reload: () => Promise<void>,
  commit: (v: any) => void,
) {
  const latest = useRef({ db, modal, status, commit });
  latest.current = { db, modal, status, commit };
  useEffect(() => {
    if (!isApple) return;
    const editing =
      status !== "Saved locally" || !!(modal && modal.kind !== "offline");
    void host("editing", { value: editing ? "1" : "0" });
  }, [modal, status]);
  useEffect(() => {
    if (!isApple) return;
    const update = (e: Event) => {
      if ((e as CustomEvent).detail) void reload();
    };
    const warn = () =>
      alert(
        "Wayfare could not schedule alerts. Check iPhone notification permissions under Settings.",
      );
    window.addEventListener("wayfare-alert-error", warn);
    window.addEventListener("wayfare-sync", update);
    return () => {
      window.removeEventListener("wayfare-sync", update);
      window.removeEventListener("wayfare-alert-error", warn);
    };
  }, []);
  useEffect(() => {
    if (!isPhone || status !== "Saved locally") return;
    let alive = true;
    async function refresh() {
      try {
        const s = await host("nearby");
        if (alive && s.minutes) await schedule(db.trips, s.minutes);
      } catch {
        if (alive) window.dispatchEvent(new Event("wayfare-alert-error"));
      }
    }
    void refresh();
    return () => {
      alive = false;
    };
  }, [db.revision, status]);
  useEffect(() => {
    if (!isPhone) return;
    let working = false;
    async function check() {
      const state = latest.current;
      if (
        working ||
        document.hidden ||
        state.modal ||
        state.status !== "Saved locally" ||
        localStorage.getItem("wf-auto") !== "on" ||
        !navigator.onLine
      )
        return;
      working = true;
      try {
        const now = Date.now();
        const next = structuredClone(state.db);
        const trip = next.trips.find((t: any) => t.id === next.current);
        if (!trip) return;
        for (const b of trip.bookings) {
          if (
            b.type !== "Flight" ||
            !b.number ||
            !b.origin ||
            !b.destination ||
            !b.time ||
            !b.date
          )
            continue;
          const diff = +local(b) - now;
          if (!Number.isFinite(diff) || diff > 86400000 || diff < -7200000)
            continue;
          const k = "wf-check-" + b.id;
          if (
            now -
              Math.max(
                Number(localStorage.getItem(k)) || 0,
                Date.parse(b.flightState?.checked) || 0,
              ) <
            1800000
          )
            continue;
          localStorage.setItem(k, String(now));
          const report = await service("status", flightFields(b));
          const current = latest.current;
          if (
            current.db.revision !== state.db.revision ||
            current.modal ||
            current.status !== "Saved locally" ||
            document.hidden
          )
            return;
          if (applyStatus(b, report)) {
            next.history = [
              ...next.history,
              state.db.trips.find((t: any) => t.id === next.current),
            ].slice(-25);
            next.future = [];
            current.commit(next);
          }
          return;
        }
      } catch {
      } finally {
        working = false;
      }
    }
    const id = setInterval(check, 60000);
    window.addEventListener("wayfare-resume", check);
    void check();
    return () => {
      clearInterval(id);
      window.removeEventListener("wayfare-resume", check);
    };
  }, []);
}
export function Devices({ c }: any) {
  const [state, load] = useState<any>({}),
    [code, setCode] = useState(""),
    [key, setKey] = useState(""),
    [feedback, say] = useState(""),
    [auto, setAuto] = useState(localStorage.getItem("wf-auto") === "on");
  async function refresh() {
    load(await host("nearby"));
  }
  useEffect(() => {
    const update = () => {
      void refresh();
    };
    update();
    window.addEventListener("wayfare-sync", update);
    return () => window.removeEventListener("wayfare-sync", update);
  }, []);
  const run = (fn: () => Promise<any>) => async () => {
    say("");
    try {
      await fn();
      await refresh();
    } catch (e: any) {
      say(e.message || String(e));
    }
  };
  return (
    <div className="devices">
      <div className="deviceHead">
        {isPhone ? <Laptop /> : <Smartphone />}
        <div>
          <b>{isPhone ? "Sync with Mac" : "Sync with iPhone"}</b>
          <small role="status">{state.message || "Checking connection…"}</small>
        </div>
      </div>
      <p>
        Open both apps on the same private Wi-Fi. Trips, trash and documents
        sync directly while both apps are open. Conflicting edits keep both
        copies.
      </p>
      {isPhone && !state.enabled && (
        <label>
          Mac pairing code
          <input
            type="password"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            value={code}
            placeholder="Paste the code from Offline on Mac"
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      {!isPhone && code && (
        <div className="deviceCode">
          <small>
            Keep this code private. Paste it into Wayfare on your iPhone.
          </small>
          <input
            aria-label="Mac pairing code"
            readOnly
            value={code}
            onClick={(e) => e.currentTarget.select()}
          />
          <button className="text" onClick={() => setCode("")}>
            Hide code
          </button>
        </div>
      )}
      <div className="row">
        {!isPhone && !code && (
          <button
            className="secondary"
            onClick={run(async () =>
              setCode(await host("nearby", { value: "enable" })),
            )}
          >
            {state.enabled ? "Show pairing code" : "Enable Mac sync"}
          </button>
        )}
        {isPhone && !state.enabled && (
          <button
            className="primary"
            disabled={code.trim().length !== 32}
            onClick={run(async () => {
              await host("nearby", { value: "pair", code: code.trim() });
              setCode("");
            })}
          >
            Pair & sync
          </button>
        )}
        {state.enabled && (
          <button
            className="text"
            disabled={state.running}
            onClick={run(() => host("nearby", { value: "retry" }))}
          >
            <RefreshCw size={15} />
            {isPhone ? "Sync now" : "Reconnect"}
          </button>
        )}
        {state.enabled && (
          <button
            className="text"
            onClick={run(async () => {
              if (
                confirm(
                  "Disconnect this device? Both local copies will stay available.",
                )
              ) {
                await host("nearby", { value: "forget" });
                setCode("");
              }
            })}
          >
            Disconnect
          </button>
        )}
      </div>
      {isPhone && (
        <>
          <button
            className="deviceLine"
            onClick={run(() =>
              host("protect", { value: state.protect ? "0" : "1" }),
            )}
          >
            <ShieldCheck size={18} />
            Face ID or passcode
            <span>{state.protect ? "On · disable" : "Enable"}</span>
          </button>
          <label className="deviceLine">
            <Bell size={18} />
            Departure alerts
            <select
              aria-label="Departure alerts"
              value={state.minutes || 0}
              onChange={(e) => {
                const mins = Number(e.target.value);
                void run(async () => {
                  if (mins) await host("authorize");
                  const n = await schedule(c.db.trips, mins);
                  say(
                    mins
                      ? n +
                          " local alerts scheduled. Custom reminders use their own lead times."
                      : "Local alerts off.",
                  );
                })();
              }}
            >
              <option value={0}>Off</option>
              {[30, 60, 90, 120, 180].map((v) => (
                <option key={v} value={v}>
                  {v} min before
                </option>
              ))}
            </select>
          </label>
          <small>
            Includes custom reminders and the next 60 upcoming alerts.
            Notification previews can show trip details.
          </small>
          <label className="deviceLine">
            <Wallet size={18} />
            Add to Apple Wallet<span>Choose .pkpass</span>
            <input
              type="file"
              accept=".pkpass,application/vnd.apple.pkpass"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f)
                  void run(async () => {
                    if (f.size > 20000000)
                      throw Error("Choose a pass under 20 MB.");
                    await host("pass", { value: await encodeBlob(f) });
                  })();
              }}
            />
          </label>
          <details>
            <summary>
              <Plane size={18} />
              Flight updates{" "}
              <span>{state.flight ? "Connected" : "Optional"}</span>
            </summary>
            <p>
              Use your Aviationstack key to request online flight reports.
              Flight numbers, dates and airports go to the provider. The key
              stays in this iPhone’s Keychain. Lookups can use paid requests.
            </p>
            {!state.flight && (
              <input
                type="password"
                autoComplete="off"
                aria-label="Aviationstack key"
                placeholder="Aviationstack API key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            )}
            <button
              className="secondary"
              disabled={!state.flight && !key.trim()}
              onClick={run(async () => {
                await host("flightKey", {
                  value: state.flight ? "" : key.trim(),
                });
                setKey("");
                setAuto(false);
                localStorage.removeItem("wf-auto");
              })}
            >
              {state.flight ? "Remove provider key" : "Save key"}
            </button>
            {state.flight && (
              <label className="deviceCheck">
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => {
                    localStorage.setItem(
                      "wf-auto",
                      e.target.checked ? "on" : "off",
                    );
                    setAuto(e.target.checked);
                  }}
                />
                Check the open trip every 30 minutes per flight, from 24 hours
                before until 2 hours after departure, while open and online.
              </label>
            )}
          </details>
        </>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  );
}
