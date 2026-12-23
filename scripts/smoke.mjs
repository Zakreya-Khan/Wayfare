import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
let b = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
  headless: true,
});
let url = process.argv[2] || pathToFileURL("dist/index.html").href;
let ctx = await b.newContext({ acceptDownloads: true }),
  p = await ctx.newPage();
let errors = [];
p.setDefaultTimeout(3200);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message.slice(0, 320));
});
p.on("dialog", (d) => d.accept());
let el = (s) => p.locator(s),
  btn = (s) => p.getByRole("button", { name: s, exact: true }).first().click(),
  click = (s) => el(s).first().click(),
  input = (s, v) => el('dialog [name="' + s + '"]').fill(v),
  submit = () => click("form [type=submit]"),
  expect = async (s) =>
    p.getByText(s, { exact: false }).first().waitFor({ state: "visible" }),
  key = (s) => p.keyboard.press(s),
  nav = (s) => el("nav").getByText(s, { exact: true }).click();
const dl = async (name) => {
  let a = p.waitForEvent("download");
  await btn(name);
  return await (await a).path();
};
try {
  await p.goto(url);
  await expect("Paris essentials");
  await btn("Optimize");
  await expect("Optimize day");
  await key("Escape");
  await btn("Share");
  let cal = await dl("Export whole trip to calendar (.ics)");
  assert(readFileSync(cal, "utf8").includes("VEVENT"));
  await p.getByText(/Map exports/).click();
  let gpx = await dl("GPX routes");
  let kml = await dl("KML pins");
  assert(readFileSync(gpx, "utf8").includes("Eiffel Tower"));
  assert(readFileSync(kml, "utf8").includes("Placemark"));
  let example = await dl("Download full trip backup");
  assert(example);
  await key("Escape");
  for (let n of [
    "Explore",
    "Saved",
    "Bookings",
    "Budget",
    "Lists",
    "Journal",
    "Today",
    "Itinerary",
  ]) {
    await nav(n);
    await p.waitForTimeout(90);
    assert(await el(".left").count());
  }
  console.log("sample, sections, optimizer and ICS passed");
  await btn("My trips");
  await btn("New trip");
  await input("dest", "Lisbon");
  await input("date", "2027-06-20");
  await input("members", "Chris");
  await submit();
  await expect("Where will you go first?");
  await btn("Add a stop");
  await btn("Add a custom place or event");
  await input("name", "Oceanarium");
  await input("start", "10:00");
  await p.getByText("Lock start time").click();
  await input("note", "private-only");
  await el("input[name=uploads]").setInputFiles({
    name: "receipt.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("receipt"),
  });
  await submit();
  await expect("Oceanarium");
  await p.waitForTimeout(220);
  await p.reload();
  await expect("Oceanarium");
  await btn("Add a stop");
  await btn("Add a custom place or event");
  await input("name", "Coffee");
  await submit();
  await expect("Set duration");
  await btn("Set duration");
  await input("minutes", "15");
  await submit();
  await expect("11:15 AM");
  await p.getByTitle("Undo", { exact: true }).click();
  await expect("Set duration");
  await p.getByTitle("Redo", { exact: true }).click();
  await expect("11:15 AM");
  console.log(
    "trip, custom stops, attachment, leg, persistence and undo passed",
  );
  await nav("Bookings");
  await btn("Add booking");
  await input("name", "My booking");
  await input("ref", "PRIVATE888");
  await el("dialog select").first().selectOption("Stay");
  await input("time", "17:00");
  await input("end", "2027-06-22");
  await input("finish", "11:00");
  await el("dialog input[name=attach]").check();
  await input("amount", "12.00");
  await submit();
  await expect("PRIVATE888");
  await nav("Budget");
  await btn("Add expense");
  await input("label", "Cozy bistro");
  await input("amount", "30.01");
  await submit();
  await expect("Cozy bistro");
  await expect("Chris pays");
  await btn("Mark paid");
  await expect("Settlement to");
  await nav("Lists");
  await btn("Packing template");
  await submit();
  await expect("Toiletries");
  await btn("New group poll");
  await input("name", "Tea?");
  await input("options", "Tea\nCoffee");
  await submit();
  await expect("0 votes");
  await nav("Journal");
  await btn("New entry");
  await input("name", "Holiday");
  await input("note", "Secret");
  await submit();
  await expect("Secret");
  await btn("Share");
  let data = readFileSync(await dl("Save HTML"), "utf8");
  assert(
    data.includes("Oceanarium") &&
      !/PRIVATE888|Secret|private-only|Cozy bistro/.test(data),
  );
  let zip = await dl("Download full trip backup");
  await key("Escape");
  await btn("My trips");
  await el("dialog input[type=file]").setInputFiles(zip);
  await expect("Oceanarium");
  await nav("Bookings");
  await expect("Ready offline");
  console.log(
    "booking, budget, transfers, packing, poll, journal, redaction, backup + restore passed",
  );
  await nav("Explore");
  await btn("Import places");
  await input("names", "Museum,38.7,-9.11\nCastle,38.72,-9.13");
  await submit();
  await expect("Castle");
  await btn("Plan from list");
  await expect("Plan from list");
  await key("Escape");
  await nav("Itinerary");
  await p.setViewportSize({ width: 375, height: 780 });
  await nav("Map");
  await expect("Layers");
  await nav("Itinerary");
  await nav("More");
  await p.getByRole("dialog").getByText("Budget", { exact: true }).click();
  await expect("Cozy bistro");
  await btn("Add expense");
  assert(await el(".sheet").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await key("Escape");
  await nav("Itinerary");
  await ctx.setOffline(true);
  await p.reload();
  await expect("Oceanarium");
  assert.deepEqual(errors, []);
  console.log(
    "saved import, phone navigation, no JS errors, offline reload passed",
  );
} catch (e) {
  console.error(String(e).slice(0, 600));
  console.log((await el("body").innerText()).slice(-850));
  process.exitCode = 1;
} finally {
  await b.close();
}
