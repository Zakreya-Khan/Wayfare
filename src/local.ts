import * as idb from "idb-keyval";
const handlers = (window as any).webkit?.messageHandlers;
const bridge = handlers?.wayfarePhone || handlers?.wayfare;
export const isPhone =
  !!handlers?.wayfarePhone && location.protocol === "file:";
export const isApple = !!bridge && location.protocol === "file:";
export const isMacApp = isApple && !isPhone;
export const seed = document.getElementById(
  "wayfare-archive",
) as HTMLScriptElement | null;
export const isPortable = location.protocol === "file:" && !!seed;
export const isDrop = !!document.querySelector('meta[name="wayfare-drop"]');
export const isHome =
  isDrop ||
  (location.protocol === "https:" &&
    !!document.querySelector('meta[name="wayfare-pwa"]'));
export const isPersonal = isApple || isPortable || isHome;
export const databaseKey =
  isPortable && !isApple
    ? "wayfare.portable." + seed!.dataset.snapshot
    : "wayfare.workspaces.v1";
export const host = (action: string, fields: any = {}) =>
  bridge.postMessage({ action, ...fields });
export const encodeBlob = (data: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("The file could not be read."));
    reader.readAsDataURL(data);
  });
export function decodeBlob(s: string, type: string) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < s.length; i += 262144)
    parts.push(
      Uint8Array.from(atob(s.slice(i, i + 262144)), (c) => c.charCodeAt(0)),
    );
  return new Blob(parts, { type });
}
export async function get<T = any>(key: string): Promise<T | undefined> {
  if (!isApple) return idb.get<T>(key);
  const value = await host("read", { key });
  if (!value) return;
  const obj = JSON.parse(value);
  return key.startsWith("file:") ? (decodeBlob(obj.data, obj.type) as T) : obj;
}
export async function set(key: string, value: any, expected?: string) {
  if (!isApple) return idb.set(key, value);
  let obj =
    value instanceof Blob
      ? { type: value.type, data: await encodeBlob(value) }
      : value;
  await host("write", {
    key,
    value: JSON.stringify(obj),
    ...(expected ? { expected } : {}),
  });
}
export async function del(key: string) {
  if (isApple) await host("remove", { key });
  else await idb.del(key);
}
export async function delMany(keys: string[]) {
  if (isApple) for (let key of keys) await del(key);
  else await idb.delMany(keys);
}
let queue = Promise.resolve();
export function update<T>(key: string, transform: (v: T | undefined) => T) {
  if (!isApple) return idb.update<T>(key, transform);
  const task = queue.then(async () => {
    const old = await get<T>(key);
    const expected = (old as any)?.revision;
    await set(key, transform(old), expected);
  });
  queue = task.catch(() => {});
  return task;
}
export function requestInstall() {
  let ev = (window as any).wayfarePrompt;
  if (ev) {
    ev.prompt();
    (window as any).wayfarePrompt = null;
    return true;
  }
  return false;
}
window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  (window as any).wayfarePrompt = ev;
});
