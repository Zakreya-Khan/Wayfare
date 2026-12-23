import { createStore, get, set, promisifyRequest, del } from "idb-keyval";
import { databaseKey, decodeBlob, encodeBlob } from "./local";
import { validate } from "./validation";
import { roads, uid } from "./domain";

const metaKey = "wayfare.home.sync.1",
  tokenKey = "wayfare.home.access.1";
const storage = createStore("keyval-store", "keyval");
const problem = "Saved here · waiting for your Mac";
export type SyncState = {
  text: string;
  last?: number;
  connect?: boolean;
  busy?: boolean;
  conflicts?: number;
  ready?: boolean;
};
export let homeState: SyncState = { text: "Stored on this iPhone" };
function report(next: Partial<SyncState>) {
  homeState = { ...homeState, ...next };
  window.dispatchEvent(new Event("wayfare-home-status"));
}
export async function cacheHome() {
  if (!window.isSecureContext || !navigator.serviceWorker || !window.caches)
    throw Error("Open the trusted HTTPS address in Safari.");
  const reg = await navigator.serviceWorker.register("/sw.js", {
    updateViaCache: "none",
  });
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(Error("Keep your Mac nearby and retry the offline download.")),
        45000,
      ),
    ),
  ]);
  if (!(await caches.match("/")))
    throw Error("The planner is still downloading. Try again in a moment.");
  if (!reg.active) await navigator.serviceWorker.ready;
  report({ ready: true });
}
class ConnectionError extends Error {}
async function send(path: string, packet: any, token?: string) {
  let res: Response;
  const body = JSON.stringify(packet);
  if (new Blob([body]).size >= 48 * 1024 * 1024)
    throw Error("Sync is over 48 MB. Back up the trip and remove large files.");
  const control = new AbortController(),
    timer = setTimeout(() => control.abort(), body.length > 512 ? 35000 : 9000);
  try {
    res = await fetch(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Wayfare-Mobile": "1",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: control.signal,
    });
  } catch {
    throw new ConnectionError(
      "Connect to the same Wi-Fi as your Mac, then try again.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    if (token) {
      await del(tokenKey);
      report({ connect: true });
    }
    throw Error(
      token
        ? "Pair again to resume sync. Your local trips are safe."
        : "That code expired or was used. Generate another code on your Mac.",
    );
  }
  if (res.status === 429)
    throw Error("Please wait a minute before entering another code.");
  if (res.status === 413)
    throw Error("Sync exceeds the 48 MB limit. Save a ZIP backup first.");
  if (res.status === 409)
    throw new ConnectionError("Another save is in progress. Retrying shortly.");
  if (!res.ok)
    throw Error("Could not sync. Check your Mac library and attachments.");
  return res.json();
}
async function withFiles(db: any, base: any) {
  const files = Object.create(null);
  for (const t of [...db.trips, ...db.trash]) {
    validate(t);
    for (const file of t.files) {
      if (files[file.id]) continue;
      const blob = await get<Blob>("file:" + file.id);
      if (!blob || blob.size !== file.size)
        throw Error(
          "A document is missing on this iPhone. Check Offline access.",
        );
      files[file.id] = JSON.stringify({
        data: await encodeBlob(blob),
        type: file.type,
      });
    }
  }
  const routes = await get("saved-routes");
  return {
    v: 1,
    trips: db.trips,
    trash: db.trash,
    base,
    files,
    ...(routes && JSON.stringify(routes).length < 1800000 ? { routes } : {}),
  };
}
async function apply(snapshot: any, db: any, meta: any, unchanged: boolean) {
  if (!snapshot.trips?.length || !snapshot.base || !snapshot.macRevision)
    throw Error("Incomplete Mac library. Check the app on your Mac.");
  const writes = new Map<string, any>();
  for (const t of [...snapshot.trips, ...snapshot.trash]) {
    validate(t);
    for (const f of t.files) {
      const key = "file:" + f.id;
      if (writes.has(key)) continue;
      const raw = snapshot.files[f.id];
      const blob = raw
        ? decodeBlob(JSON.parse(raw).data, f.type)
        : await get<Blob>(key);
      if (!blob || blob.size !== f.size)
        throw Error("Transfer incomplete. Please retry while near your Mac.");
      if (raw) writes.set(key, blob);
    }
  }
  const same = db && unchanged;
  const current = snapshot.trips.some((t: any) => t.id === db?.current)
    ? db.current
    : snapshot.trips.some((t: any) => t.id === snapshot.current)
      ? snapshot.current
      : snapshot.trips[0].id;
  const next = same
    ? db
    : {
        trips: snapshot.trips,
        trash: snapshot.trash,
        current,
        revision: uid(),
        history: [],
        future: [],
      };
  if (!same) writes.set(databaseKey, next);
  const now = Date.now();
  const conflicts = snapshot.conflicts || 0;
  writes.set(metaKey, {
    base: snapshot.base,
    macRevision: snapshot.macRevision,
    phoneRevision: next.revision,
    last: now,
    conflicts,
  });
  if (snapshot.routes) {
    const local = await get("saved-routes");
    writes.set("saved-routes", { ...snapshot.routes, ...local });
  }
  // Commit the files, data and common ancestor together, only if the phone has not advanced.
  await storage("readwrite", (store) => {
    const check = store.get(databaseKey);
    check.onsuccess = () => {
      if (check.result?.revision !== db?.revision) {
        store.transaction.abort();
        return;
      }
      for (const [key, value] of writes) store.put(value, key);
    };
    return promisifyRequest(store.transaction);
  });
  if (writes.has("saved-routes"))
    Object.assign(roads, writes.get("saved-routes"));
  report({
    last: now,
    connect: false,
    conflicts,
    text: conflicts ? "Both edits saved · check My trips" : "Synced with Mac",
  });
  return next;
}
export async function pair(code: string) {
  const clean = code.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[A-F0-9]{16}$/.test(clean))
    throw Error("Enter the 16 characters shown on your Mac.");
  const { token } = await send("/pair", { code: clean });
  await set(tokenKey, token);
  report({ connect: false });
}
export async function firstDownload() {
  const token = await get(tokenKey);
  if (!token) throw Error("Enter a new code from your Mac.");
  const snapshot = await send("/exchange", { read: true }, token);
  return apply(snapshot, undefined, null, false);
}
export async function hasAccess() {
  return !!(await get(tokenKey));
}
let busy = false;
export async function exchange(
  available: () => boolean,
  reload: () => Promise<void>,
) {
  if (busy || !available()) return;
  busy = true;
  report({ busy: true });
  try {
    const token = await get(tokenKey);
    const meta = await get(metaKey);
    if (!token) {
      report({ text: "Pair with your Mac", connect: true });
      return;
    }
    if (!homeState.last && meta?.last)
      report({ last: meta.last, conflicts: meta.conflicts });
    const db = await get(databaseKey);
    if (!db || !available()) return;
    const dirty = meta?.phoneRevision !== db.revision;
    if (!dirty) {
      const probe = await send("/exchange", { probe: meta.macRevision }, token);
      if (probe.current === true) {
        const now = Date.now();
        report({ text: "Synced with Mac", last: now, connect: false });
        return;
      }
    }
    if (!available()) return;
    const packet = dirty
      ? await withFiles(db, meta?.base || {})
      : { read: true };
    const snapshot = await send("/exchange", packet, token);
    if (!available()) return;
    // If the Mac had no competing updates, retain the phone's undo history.
    const phoneWon = dirty && snapshot.sameAsPhone === true;
    const next = await apply(snapshot, db, meta, phoneWon);
    if (next.revision !== db.revision) {
      await reload();
      const bc = new BroadcastChannel("wayfare-sync:" + databaseKey);
      bc.postMessage("change");
      bc.close();
    }
  } catch (e: any) {
    report({
      text:
        e instanceof ConnectionError
          ? problem
          : e?.name === "QuotaExceededError"
            ? "Storage full · save a backup before retrying"
            : e?.message || problem,
    });
  } finally {
    busy = false;
    report({ busy: false });
  }
}
