import { fingerprint } from "../src/dropHash.ts";
import { newTrip } from "../src/domain.ts";
import { validate } from "../src/validation.ts";
import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
const target = process.argv[2];
if (!target?.endsWith(".zip"))
  throw Error("Choose an unused .zip path for the test fixture.");
const t = newTrip(
  "Weekend in Paris",
  "Paris",
  "2030-05-04",
  3,
  "Europe/Paris",
  ["Alex", "Sam"],
  "EUR",
);
const note = strToU8(
  "Synthetic attachment for offline tests. Meet at the museum.",
);
t.files.push({
  id: "demo-attachment",
  type: "text/plain",
  name: "Meetup.txt",
  size: note.length,
});
t.journal.push({
  id: "demo-entry",
  name: "Museum",
  date: t.date,
  note: "Pick up a map.",
  files: ["demo-attachment"],
});
const entries = {
  "trip.json": strToU8(JSON.stringify(validate(t))),
  "files/demo-attachment": note,
};
entries["transfer.json"] = strToU8(
  JSON.stringify({
    version: 1,
    at: Date.now(),
    records: [{ id: t.id, hash: await fingerprint(entries), parents: [] }],
  }),
);
writeFileSync(target, zipSync(entries), { mode: 0o600, flag: "wx" });
