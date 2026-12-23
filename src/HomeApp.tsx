import React, { useState, useEffect, useRef } from "react";
import {
  ArrowUpFromLine,
  Smartphone,
  WifiOff,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  Laptop,
  FolderOpen,
  PlusSquare,
} from "lucide-react";
import { host, isDrop, isHome, isMacApp, databaseKey, get } from "./local";
import {
  cacheHome,
  homeState,
  exchange,
  pair,
  firstDownload,
  hasAccess,
} from "./homeSync";
import "./home.css";
const installed = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as any).standalone === true;
const showTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function PairForm({
  submit,
  disabled = false,
}: {
  submit: (s: string) => void;
  disabled?: boolean;
}) {
  const [code, set] = useState("");
  return (
    <form
      className="homePair"
      onSubmit={(e) => {
        e.preventDefault();
        submit(code);
      }}
    >
      <label htmlFor="homeCode">One-time code from Wayfare on your Mac</label>
      <input
        id="homeCode"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        maxLength={22}
        placeholder="XXXX XXXX XXXX XXXX"
        value={code}
        onChange={(e) => set(e.target.value.toUpperCase())}
      />
      <button
        className="primary"
        disabled={disabled || code.replace(/[-\s]/g, "").length !== 16}
      >
        {disabled ? "Connecting…" : "Pair with Mac"}
      </button>
    </form>
  );
}
export function HomeSetup({ open }: { open: (db: any) => void }) {
  const [busy, wait] = useState(false),
    [error, say] = useState(""),
    [cached, ready] = useState(false),
    [paired, set] = useState(false);
  const standalone = installed();
  async function prepare() {
    say("");
    try {
      await cacheHome();
      ready(true);
      if (standalone && (await hasAccess())) {
        set(true);
        await connect("");
      }
    } catch (e: any) {
      say(
        e.message ||
          "Could not save Wayfare offline. Check your Wi-Fi and storage.",
      );
    }
  }
  useEffect(() => {
    void prepare();
  }, []);
  async function connect(code: string) {
    if (busy) return;
    wait(true);
    say("");
    try {
      navigator.storage?.persist?.().catch(() => false);
      if (code) {
        await pair(code);
        set(true);
      }
      open(await firstDownload());
    } catch (e: any) {
      set(await hasAccess());
      say(e.message || "Please retry with your Mac nearby.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className="homeWelcome">
      <section>
        <div className="homeBrand">
          <img src="/icon-192.png" alt="" />
          Wayfare
        </div>
        <div className="homeText">
          <small>PERSONAL EDITION</small>
          <h1>
            {standalone
              ? "Bring your trips with you."
              : "Your planner, even in airplane mode."}
          </h1>
          <p>
            {standalone
              ? "Pair once to copy your trips, bookings, maps and documents to this iPhone."
              : "Add Wayfare to your Home Screen first. You’ll pair with your Mac inside the installed app."}
          </p>
        </div>
        <div className="homeSteps">
          {standalone ? (
            <>
              <div>
                <Laptop />
                <p>
                  <b>Open Wayfare on your Mac</b>Press ⌘S, then choose “New
                  iPhone code”. Keep both devices on the same Wi-Fi.
                </p>
              </div>
              {paired ? (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => connect("")}
                >
                  {busy ? "Saving your trips…" : "Retry download"}
                </button>
              ) : (
                <PairForm disabled={busy || !cached} submit={connect} />
              )}
            </>
          ) : (
            <>
              <div>
                <ArrowUpFromLine />
                <p>
                  <b>1 · In Safari, tap Share</b>Look in the page menu if Share
                  is hidden.
                </p>
              </div>
              <div>
                <PlusSquare />
                <p>
                  <b>2 · Add to Home Screen</b>Keep “Open as Web App” on if
                  shown, then tap Add.
                </p>
              </div>
              <div>
                <Smartphone />
                <p>
                  <b>3 · Open the Wayfare icon</b>Enter the code from your Mac
                  to download your trips.
                </p>
              </div>
            </>
          )}
          {error && (
            <div role="alert">
              <p>{error}</p>
              {!cached && (
                <button className="text" onClick={prepare}>
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
        <footer>
          {cached ? <ShieldCheck /> : <WifiOff />}
          {cached
            ? "Planner cached · private local connection"
            : "Preparing offline planner…"}
        </footer>
      </section>
    </main>
  );
}
function useStateOfSync() {
  const [state, set] = useState(homeState);
  useEffect(() => {
    const change = () => set(homeState);
    change();
    window.addEventListener("wayfare-home-status", change);
    return () => window.removeEventListener("wayfare-home-status", change);
  }, []);
  return state;
}
export function useHomeSync(
  db: any,
  modal: any,
  status: string,
  reload: () => Promise<void>,
) {
  const refs = useRef({ db, modal, status, reload });
  refs.current = { db, modal, status, reload };
  useEffect(() => {
    if (isDrop || (!isHome && !isMacApp)) return;
    const active = () =>
      !document.hidden &&
      refs.current.status === "Saved locally" &&
      (!refs.current.modal || refs.current.modal.kind === "offline");
    const sync = async () => {
      if (!active()) return;
      if (isMacApp) {
        try {
          const revision = await host("revision");
          if (revision !== refs.current.db.revision && active())
            await refs.current.reload();
        } catch {}
      } else await exchange(active, refs.current.reload);
    };
    const poll = setInterval(sync, isMacApp ? 4500 : 30000);
    window.addEventListener("wayfare-check", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    window.addEventListener("pageshow", sync);
    if (isHome) void cacheHome().catch(() => {});
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("wayfare-check", sync);
    };
  }, []);
  useEffect(() => {
    if (isDrop || !isHome || status !== "Saved locally") return;
    const id = setTimeout(
      () => window.dispatchEvent(new Event("wayfare-check")),
      1600,
    );
    return () => clearTimeout(id);
  }, [db.revision, status, modal?.kind]);
}
export function HomeSync() {
  const state = useStateOfSync();
  const [error, say] = useState("");
  const check = () => window.dispatchEvent(new Event("wayfare-check"));
  return (
    <div className="devices">
      <div className="deviceHead">
        <Laptop />
        <div>
          <b>Mac sync</b>
          <small role="status">{state.busy ? "Syncing…" : state.text}</small>
        </div>
      </div>
      {state.last && <small>Last connected · {showTime(state.last)}</small>}
      {state.conflicts ? (
        <p>We kept both versions. Review the iPhone copy in My trips.</p>
      ) : null}
      <p>
        Edits save here first. Open Wayfare on the same Wi-Fi as your awake Mac
        to sync. Keep a separate ZIP backup before travelling.
      </p>
      {state.connect ? (
        <PairForm
          submit={async (code) => {
            try {
              await pair(code);
              say("");
              check();
            } catch (e: any) {
              say(e.message);
            }
          }}
        />
      ) : (
        <button className="secondary" disabled={state.busy} onClick={check}>
          <RefreshCw size={15} />
          Sync now
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function MacHome() {
  const [data, set] = useState<any>(),
    [error, say] = useState(""),
    [code, show] = useState("");
  async function load(value = "") {
    try {
      const d = await host("mobile", { value });
      set(d);
      if (d?.code) show(d.code.match(/.{4}/g).join(" "));
      if (!d?.pending) show("");
    } catch {
      if (value)
        say("Could not access the local web app. Check the Mac helper.");
    }
  }
  useEffect(() => {
    void load();
    const id = setInterval(() => load(), 5000);
    return () => clearInterval(id);
  }, []);
  if (!data) return null;
  return (
    <div className="devices homeMac">
      <div className="deviceHead">
        <Smartphone />
        <div>
          <b>Wayfare on iPhone</b>
          <small>
            {data.paired
              ? data.activity?.at
                ? "Last connected · " + showTime(data.activity.at)
                : "Paired · waiting for first sync"
              : "Private Home Screen app · no Xcode"}
          </small>
        </div>
      </div>
      <details open={!data.paired}>
        <summary>Install from Safari</summary>
        <p>
          AirDrop the Wayfare certificate to your own iPhone. Install the
          profile in Settings and enable its trust under General → About →
          Certificate Trust Settings. Only trust the certificate you received
          directly from this Mac.
        </p>
        <small>
          {data.issuer} · SHA-256
          <br />
          {data.fingerprint}
        </small>
        <button className="text" onClick={() => load("cert")}>
          <FolderOpen />
          Show certificate in Finder
        </button>
        <div className="homeScan">
          <img src={data.qr} alt="Scan to open Wayfare in Safari" />
          <p>
            Scan on the same Wi-Fi. In Safari choose Share → Add to Home Screen,
            then open the new icon.<small>{data.url}</small>
          </p>
        </div>
      </details>
      {code ? (
        <>
          <input
            aria-label="One-time iPhone code"
            readOnly
            value={code}
            onClick={(e) => e.currentTarget.select()}
          />
          <small>Valid for 15 minutes and one use. Hide after pairing.</small>
          <button className="text" onClick={() => show("")}>
            Hide code
          </button>
        </>
      ) : (
        <button
          className="primary"
          onClick={() => {
            if (
              !data.paired ||
              confirm(
                "Pairing a new browser will replace the previous connection when the code is used. Continue?",
              )
            )
              void load("pair");
          }}
        >
          New iPhone code
        </button>
      )}
      {(data.paired || code) && (
        <button
          className="text"
          onClick={() => {
            if (
              confirm(
                "Revoke web access and any unused code? Offline data on the phone will remain.",
              )
            )
              void load("revoke");
          }}
        >
          Revoke web access
        </button>
      )}
      {error && <p>{error}</p>}
    </div>
  );
}
