import { useState, useEffect, useRef } from "react";
import {
  Share,
  PlusSquare,
  Smartphone,
  CircleCheck,
  ArrowDownToLine,
  Send,
} from "lucide-react";
import { isMacApp, host, encodeBlob, get } from "./local";
import { download } from "./io";
import {
  prepare,
  preview,
  accept,
  markShared,
  rollbackKey,
  type Choice,
} from "./dropTransfer";
import "./airdrop.css";

let cacheTask: Promise<boolean> | undefined;
export function installCache() {
  return (cacheTask ??= (async () => {
    try {
      if (!navigator.serviceWorker || !window.caches) return false;
      if (navigator.serviceWorker.controller && (await caches.match("/")))
        return true;
      await navigator.serviceWorker.register("/sw.js", {
        updateViaCache: "none",
      });
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(reject, 60000)),
      ]);
      return !!(await caches.match("/"));
    } catch {
      return false;
    }
  })());
}
function CacheState() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    installCache().then(setOk);
  }, []);
  if (isMacApp) return null;
  return (
    <div role="status" className="dropCache">
      {ok ? (
        <>
          <CircleCheck size={17} />
          Ready offline on this device
        </>
      ) : ok === false ? (
        <>
          <span>
            Offline download incomplete. Reconnect in Safari and check storage.
          </span>
          <button
            onClick={() => {
              cacheTask = undefined;
              setOk(null);
              installCache().then(setOk);
            }}
          >
            Retry
          </button>
        </>
      ) : (
        "Saving Wayfare for offline use…"
      )}
    </div>
  );
}
const when = (time: number) =>
  new Date(time).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function AirDropPanel({
  c,
  open,
}: {
  c?: any;
  open?: (db: any) => void;
}) {
  const db = c?.db,
    [busy, wait] = useState(false),
    [error, say] = useState(""),
    [incoming, show] = useState<Awaited<ReturnType<typeof preview>>>(),
    [out, setOut] = useState<Awaited<ReturnType<typeof prepare>>>(),
    [info, setInfo] = useState<any>({}),
    [all, setAll] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setOut(undefined);
    show(undefined);
    if (!db) return;
    Promise.all([
      get("drop-export"),
      get("drop-import"),
      get(rollbackKey),
      isMacApp ? host("dropInfo").catch(() => null) : null,
    ])
      .then(([sent, received, backup, install]) =>
        setInfo({ sent, received, backup, install }),
      )
      .catch(() => {});
  }, [db?.revision]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await work();
    } catch (e: any) {
      say(
        e?.name === "AbortError"
          ? "Sharing cancelled."
          : String(
              e?.message || "Unable to open this ZIP. Try a new transfer.",
            ).slice(0, 200),
      );
    } finally {
      wait(false);
    }
  }
  const inspect = (file: Blob) =>
    run(async () => {
      setOut(undefined);
      show(undefined);
      show(await preview(file, db));
    });
  const selected =
    db &&
    (all ? [c.t, ...db.trips.filter((t: any) => t.id !== c.t.id)] : [c.t]);
  const shareable =
    out && (isMacApp || navigator.canShare?.({ files: [out.file] }));
  const counts = (t: any) =>
    t.days.length +
    " days · " +
    t.bookings.length +
    " bookings · " +
    t.costs.length +
    " expenses · " +
    t.files.length +
    " files";
  return (
    <section className="dropPanel">
      {db && (
        <>
          <h3>AirDrop sync</h3>
          {!isMacApp && <CacheState />}
          {info.install && (
            <details open={!info.sent}>
              <summary>Install Wayfare on iPhone</summary>
              <div className="homeScan">
                <img src={info.install.qr} alt="Wayfare install QR" />
                <p>
                  Scan with Camera. Open in Safari and sign in if prompted.
                  Choose Share → Add to Home Screen. Open Wayfare from the new
                  icon.
                </p>
              </div>
              <small>{info.install.url}</small>
            </details>
          )}
          {!incoming && (
            <>
              <p>
                Send your latest trips and documents. Save the received ZIP in
                Files or Downloads, then import it in Wayfare on the other
                device.
              </p>
              {db.trips.length > 1 ? (
                <select
                  aria-label="Trips to send"
                  value={all ? "all" : "one"}
                  onChange={(e) => {
                    setAll(e.target.value === "all");
                    setOut(undefined);
                  }}
                >
                  <option value="all">
                    All {db.trips.length} active trips
                  </option>
                  <option value="one">{c.t.name} only</option>
                </select>
              ) : (
                <small>{counts(c.t)}</small>
              )}
              {!out ? (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() =>
                    run(async () => setOut(await prepare(selected)))
                  }
                >
                  <Send size={16} />
                  Prepare AirDrop file
                </button>
              ) : (
                <>
                  <small>
                    {out.records.length} trip(s) ·{" "}
                    {(out.file.size / 1048576).toFixed(2)} MB · Unencrypted ZIP.
                    Choose only your own device.
                  </small>
                  {shareable && (
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        run(async () => {
                          if (isMacApp)
                            await host("airdrop", {
                              value: await encodeBlob(out.file),
                              name: out.file.name,
                            });
                          else await navigator.share({ files: [out.file] });
                          await markShared(out);
                          setInfo({ ...info, sent: out.at });
                        })
                      }
                    >
                      <Share size={16} />
                      Share via AirDrop
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        download(out.file, out.file.name, out.file.type);
                        await markShared(out);
                        setInfo({ ...info, sent: out.at });
                      })
                    }
                  >
                    Save ZIP
                  </button>
                  {!shareable && (
                    <small>
                      Save the ZIP, then press and hold it in Files and choose
                      Share → AirDrop.
                    </small>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
      <input
        hidden
        style={{ display: "none" }}
        ref={input}
        type="file"
        aria-label="Choose Wayfare ZIP"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) inspect(f);
        }}
      />
      {!incoming ? (
        <button
          className={db ? "" : "primary"}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <ArrowDownToLine size={17} />
          Import AirDrop ZIP
        </button>
      ) : (
        <>
          <strong>Review transfer</strong>
          {!!incoming.at && <small>Created {when(incoming.at)}</small>}
          {incoming.rows.map((row, i) => (
            <div className="dropRow" key={row.t.id}>
              <b>{row.t.name}</b>
              <small>{counts(row.t)}</small>
              <strong>{row.status}</strong>
              {row.local && row.status !== "Already up to date" && (
                <small>On this device · {counts(row.local)}</small>
              )}
              {row.status !== "Already up to date" && (
                <select
                  disabled={busy}
                  aria-label={"Action for " + row.t.name}
                  value={row.choice}
                  onChange={(e) =>
                    show({
                      ...incoming,
                      rows: incoming.rows.map((r, j) =>
                        i === j
                          ? { ...r, choice: e.target.value as Choice }
                          : r,
                      ),
                    })
                  }
                >
                  <option value="keep">
                    {row.local ? "Keep this device’s version" : "Skip trip"}
                  </option>
                  {(row.local || row.status === "New trip") && (
                    <option value="update">
                      {row.local ? "Replace with incoming version" : "Add trip"}
                    </option>
                  )}
                  {row.status !== "New trip" && (
                    <option value="copy">Import as a separate copy</option>
                  )}
                </select>
              )}
            </div>
          ))}
          {db && (
            <small>
              Replacements overwrite the selected trips. A backup of the current
              library will be available until the next import.
            </small>
          )}
          <button
            disabled={busy || !incoming.rows.some((r) => r.choice !== "keep")}
            className="primary"
            onClick={() =>
              run(async () => {
                navigator.storage?.persist?.().catch(() => false);
                const next = await accept(incoming.rows, db);
                (open || c.onTransfer)(next);
              })
            }
          >
            Import selected trips
          </button>
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              say("");
            }}
          >
            Cancel
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {busy && <small>Working on this device…</small>}
      {!incoming && (
        <>
          {info.sent && <small>Last export prepared · {when(info.sent)}</small>}
          {info.received && <small>Last import · {when(info.received)}</small>}
          {info.backup && (
            <button disabled={busy} onClick={() => inspect(info.backup)}>
              Review pre-import backup
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function DropSetup({ open }: { open: (db: any) => void }) {
  const standalone =
    !!(navigator as any).standalone ||
    matchMedia("(display-mode: standalone)").matches;
  return (
    <main className="homeWelcome">
      <section>
        <div className="homeBrand">
          <img src="/icon-192.png" alt="" />
          Wayfare
        </div>
        <div className="homeText">
          <small>PERSONAL EDITION</small>
          <h1>{standalone ? "Bring your trips." : "Take Wayfare offline."}</h1>
          <p>
            {standalone
              ? "On your Mac, open Wayfare → Offline → Prepare AirDrop file. Send it to this iPhone and save the ZIP in Files."
              : "Install once in Safari. Your trips and receipts stay on your devices, and you choose when to transfer them."}
          </p>
        </div>
        {standalone ? (
          <>
            <CacheState />
            <AirDropPanel open={open} />
            <footer>
              Keep a backup on your Mac. Removing the app or clearing its data
              can erase local edits.
            </footer>
          </>
        ) : (
          <>
            <div className="homeSteps">
              <div>
                <Share />
                <span>
                  <b>Open in iPhone Safari</b>
                  <p>Tap Share, or open the More menu and choose Share.</p>
                </span>
              </div>
              <div>
                <PlusSquare />
                <span>
                  <b>Add to Home Screen</b>
                  <p>Turn on Open as Web App if shown, then tap Add.</p>
                </span>
              </div>
              <div>
                <Smartphone />
                <span>
                  <b>Open the Wayfare icon</b>
                  <p>
                    Stay online until you see Ready offline. Import your AirDrop
                    ZIP there.
                  </p>
                </span>
              </div>
            </div>
            <footer>
              No certificate, VPN or App Store installation needed.
            </footer>
          </>
        )}
      </section>
    </main>
  );
}
