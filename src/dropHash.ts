import { validate } from "./validation.ts";
export type Entries = Record<string, Uint8Array>;
export async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function fingerprint(z: Entries) {
  const t = validate(JSON.parse(new TextDecoder().decode(z["trip.json"])));
  const files = [];
  for (const f of t.files) files.push(await digest(z["files/" + f.id]));
  const data = JSON.stringify({ trip: t, files }, (_, obj) =>
    obj && typeof obj === "object" && !Array.isArray(obj)
      ? Object.fromEntries(
          Object.keys(obj)
            .sort()
            .map((k) => [k, obj[k]]),
        )
      : obj,
  );
  return digest(new TextEncoder().encode(data));
}
