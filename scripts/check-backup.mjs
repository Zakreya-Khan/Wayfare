import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { strFromU8, unzipSync } from "fflate";
import { validate } from "../src/validation.ts";
import { ledger, money } from "../src/domain.ts";
import { issues } from "../src/travel.ts";
const file = process.argv[2];
if (!file) throw Error("Pass a trusted Wayfare ZIP as an argument.");
const input = unzipSync(readFileSync(file));
const trip = validate(JSON.parse(strFromU8(input["trip.json"])));
for (const f of trip.files) assert(input["files/" + f.id].length === f.size);
const origin = "http://127.0.0.1:4387";
let stage = "launch";
const b = await chromium.launch({ channel: "chrome" });
try {
  const ctx = await b.newContext({ acceptDownloads: true });
  await ctx.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/")
      ? r.continue()
      : r.abort(),
  );
  const p = await ctx.newPage();
  p.setDefaultTimeout(7000);
  let errors = 0;
  p.on("pageerror", () => errors++);
  const btn = (n) =>
    p.getByRole("button", { name: n, exact: true }).first().click();
  const close = () => p.keyboard.press("Escape");
  const dl = async (n) => {
    const event = p.waitForEvent("download");
    await btn(n);
    return readFileSync(await (await event).path());
  };
  const nav = (n) => p.locator("nav").getByText(n, { exact: true }).click();
  const includes = async (v) =>
    assert((await p.locator("body").innerText()).includes(v));
  await p.goto(origin);
  stage = "restore";
  await btn("My trips");
  await p.locator("dialog input[type=file]").setInputFiles(file);
  await p.getByText(trip.name, { exact: true }).first().waitFor();
  await nav("Bookings");
  await includes("All " + trip.bookings.length);
  await includes(trip.files.length + " files");
  if (trip.files.length)
    await p
      .getByText("Ready offline", { exact: true })
      .nth(trip.files.length - 1)
      .waitFor();
  assert.equal(await p.locator(".ticket").count(), trip.bookings.length);
  for (const issue of issues(trip)) await includes(issue.text);
  stage = "flight controls";
  if (trip.bookings.some((x) => x.number && x.origin)) {
    await p.locator(".boarding").first().click();
    await includes("Flight status");
    await p.getByText("Record an airline update").click();
    await p.locator("dialog input[name=gate]").fill("TEST GATE");
    await btn("Save airline update");
    await includes("TEST GATE");
    await p.keyboard.press("Control+z");
    await p.locator("dialog").waitFor({ state: "hidden" });
  }
  stage = "ledger";
  await nav("Budget");
  await includes(money(ledger(trip).total, trip.currency));
  stage = "exports";
  await btn("Share");
  const pub = (await dl("Save HTML")).toString();
  assert(!trip.bookings.some((v) => v.ref && pub.includes(v.ref)));
  await p.getByLabel(/Include booking names/).check();
  const book = (await dl("Save HTML")).toString();
  assert(book.length > pub.length);
  assert(!trip.bookings.some((v) => v.ref && book.includes(v.ref)));
  const ics = (await dl("Export whole trip to calendar (.ics)")).toString();
  assert.equal(
    ics.split("BEGIN:VEVENT").length - 1,
    trip.days.reduce((n, d) => n + d.stops.length, 0) +
      trip.bookings.filter((x) => x.timeline !== false).length,
  );
  assert(!ics.includes("Invalid DateTime"));
  const archived = unzipSync(await dl("Download full trip backup"));
  const copy = validate(JSON.parse(strFromU8(archived["trip.json"])));
  assert.equal(copy.bookings.length, trip.bookings.length);
  assert.equal(copy.costs.length, trip.costs.length);
  assert.equal(copy.notes, trip.notes);
  for (const [i, v] of trip.bookings.entries()) {
    assert(copy.bookings[i].ref === v.ref);
    assert(copy.bookings[i].sourceText === v.sourceText);
  }
  for (const [i, f] of copy.files.entries())
    assert(
      Buffer.compare(
        archived["files/" + f.id],
        input["files/" + trip.files[i].id],
      ) === 0,
    );
  await close();
  stage = "offline reopen";
  await p.reload();
  await p.getByText(trip.name, { exact: true }).first().waitFor();
  await ctx.setOffline(true);
  await p.reload();
  await p.getByText(trip.name, { exact: true }).first().waitFor();
  await nav("Bookings");
  await btn("Check offline access");
  await p
    .getByText(
      new RegExp(
        trip.files.length + " of " + trip.files.length + " documents readable",
      ),
    )
    .waitFor();
  await close();
  stage = "mobile reservation display";
  await p.setViewportSize({ width: 375, height: 812 });
  assert(
    await p
      .locator(".ticket")
      .evaluateAll((els) =>
        els.every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
  );
  assert.equal(errors, 0);
  console.log(
    "Private round trip passed with " +
      trip.days.length +
      " days, " +
      trip.bookings.length +
      " bookings, " +
      trip.costs.length +
      " costs and " +
      trip.files.length +
      " byte-identical attachments. Offline reload, narrow layout, flight update, warnings, ICS and snapshot filtering passed.",
  );
} catch (e) {
  console.log(
    "Failed at " +
      stage +
      " (" +
      e.name +
      ") " +
      e.stack
        .split("\n")
        .filter((r) => r.includes("check-backup.mjs"))
        .slice(-1)[0],
  );
  process.exitCode = 1;
} finally {
  await b.close();
}
