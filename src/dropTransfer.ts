import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { get, set, update, databaseKey } from "./local";
import { checkEntries, restoreEntries, packEntries } from "./io";
import { uid, type Trip } from "./domain";
import { fingerprint, type Entries } from "./dropHash";

const key = (id: string) => "drop-lineage:" + id;
const historyOf = async (id: string) => (await get<string[]>(key(id))) || [];
const remember = (id: string, hashes: string[]) =>
  set(key(id), Array.from(new Set(hashes.reverse())).slice(0, 100).reverse());
const mime = "application/zip";
export const rollbackKey = "file:wayfare-undo-air";
export type RecordEntry = { id: string; hash: string; parents: string[] };
export async function prepare(trips: Trip[]) {
  const records: RecordEntry[] = [],
    out: Entries = {};
  let size = 0;
  for (const [i, t] of trips.entries()) {
    const entries = await packEntries(t);
    for (const [name, bytes] of Object.entries(entries)) {
      size += bytes.byteLength;
      if (size > 500e6 || bytes.length > 100e6)
        throw Error(
          "This transfer is too large. Send trips separately or remove large attachments.",
        );
      out[(i ? "trips/" + i + "/" : "") + name] = bytes;
    }
    const hash = await fingerprint(entries);
    records.push({
      id: t.id,
      hash,
      parents: (await historyOf(t.id)).filter((h) => h !== hash),
    });
  }
  const at = Date.now();
  out["transfer.json"] = strToU8(JSON.stringify({ version: 1, at, records }));
  const file = new File(
    [zipSync(out, { level: 1 }).slice()],
    "Wayfare-" +
      new Date(at)
        .toISOString()
        .slice(0, 16)
        .replace("T", "-")
        .replace(":", "") +
      ".zip",
    { type: mime },
  );
  return { file, records, at };
}
export async function markShared(batch: Awaited<ReturnType<typeof prepare>>) {
  for (const r of batch.records)
    await remember(r.id, [...(await historyOf(r.id)), r.hash]);
  await set("drop-export", batch.at);
}
export type Choice = "keep" | "update" | "copy";
export type Row = {
  t: Trip;
  z: Entries;
  r: RecordEntry;
  status: string;
  choice: Choice;
  local?: Trip;
};
export async function preview(file: Blob, db: any) {
  if (file.size > 520e6) throw Error("This transfer exceeds 520 MB.");
  let size = 0;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(item) {
      if (
        !/^(transfer\.json|(?:trips\/\d+\/)?(?:trip\.json|paths\.json|files\/[^/]+))$/.test(
          item.name,
        )
      )
        return false;
      size += item.originalSize;
      if (
        size > 501e6 ||
        item.originalSize > 100e6 ||
        (item.name === "transfer.json" && item.originalSize > 1e6)
      )
        throw Error("Archive too large.");
      return true;
    },
  });
  const meta =
    entries["transfer.json"] && JSON.parse(strFromU8(entries["transfer.json"]));
  if (
    meta !== undefined &&
    (meta?.version !== 1 ||
      !Array.isArray(meta.records) ||
      !meta.records.length ||
      meta.records.length > 500)
  )
    throw Error("Unsupported transfer version.");
  const rows: Row[] = [];
  for (let i = 0; i < (meta?.records.length || 1); i++) {
    const prefix = i ? "trips/" + i + "/" : "";
    const z = Object.fromEntries(
      Object.entries(entries)
        .filter(([k]) => (i ? k.startsWith(prefix) : !k.startsWith("trips/")))
        .map(([k, v]) => [k.slice(prefix.length), v]),
    );
    const t = checkEntries(z),
      hash = await fingerprint(z);
    const r: RecordEntry = meta
      ? meta.records[i]
      : { id: t.id, hash, parents: [] };
    if (
      r?.id !== t.id ||
      r.hash !== hash ||
      !Array.isArray(r.parents) ||
      r.parents.length > 100 ||
      r.parents.some(
        (h) => typeof h !== "string" || !/^[a-f0-9]{64}$/.test(h),
      ) ||
      rows.some((row) => row.t.id === t.id)
    )
      throw Error(
        "Transfer check failed. Make a fresh ZIP on the sending device.",
      );
    const trips: Trip[] = db?.trips || [];
    const local =
      trips.find((l) => l.id === t.id) ||
      (!meta
        ? trips.find((l) => l.days[0]?.id && l.days[0].id === t.days[0]?.id)
        : undefined);
    let status = "New trip",
      choice: Choice = "update";
    if (local) {
      if (rows.some((row) => row.local === local))
        throw Error("Two copies match one trip. Send them separately.");
      const current = await fingerprint(await packEntries(local));
      const seen = await historyOf(local.id);
      if (current === hash) {
        status = "Already up to date";
        choice = "keep";
      } else if (seen.includes(hash)) {
        status = "Older or previously sent copy";
        choice = "keep";
      } else if (r.parents.includes(current)) status = "Incoming update";
      else {
        status = "Different versions · check before replacing";
        choice = "keep";
      }
    } else if (db?.trash?.some((l: Trip) => l.id === t.id)) {
      status = "In local trash · import as a copy";
      choice = "keep";
    }
    rows.push({ t, z, r, status, choice, local });
  }
  return { rows, at: typeof meta?.at === "number" ? meta.at : 0 };
}
export async function accept(rows: Row[], db: any) {
  const chosen = rows.filter((r) => r.choice !== "keep");
  if (!chosen.length) throw Error("No changes selected.");
  if ((await get(databaseKey))?.revision !== db?.revision)
    throw Error("Library changed. Reopen the transfer.");
  const trips: Trip[] = [...(db?.trips || [])];
  const backup = db && (await prepare(trips));
  const log: RecordEntry[] = [];
  let first = "";
  for (const row of chosen) {
    const copy = row.choice === "copy";
    const t = await restoreEntries(row.z, !copy);
    if (copy) t.name += " (copy)";
    if (!first) first = t.id;
    if (row.local && !copy) trips[trips.indexOf(row.local)] = t;
    else trips.push(t);
    if (!copy) log.push(row.r);
  }
  if (backup) await set(rollbackKey, backup.file);
  const next = {
    ...db,
    trips,
    current: first,
    revision: uid(),
    history: [],
    future: [],
    trash: db?.trash || [],
  };
  await update<any>(databaseKey, (old) => {
    if (old?.revision !== db?.revision)
      throw Error("Library changed. Reopen the transfer.");
    return next;
  });
  try {
    for (const r of log) await remember(r.id, [...r.parents, r.hash]);
    await set("drop-import", Date.now());
  } catch {
    /* The library is committed. Missing ancestry requires manual review next time. */
  }
  return next;
}
