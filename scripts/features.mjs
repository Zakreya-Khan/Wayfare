import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ acceptDownloads: true });
p.setDefaultTimeout(4500);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const input = (key, value) =>
  p.locator("dialog [name=" + key + "]").fill(value);
const see = (t) => p.getByText(t).first().waitFor();
const close = () => p.keyboard.press("Escape");
const menu = async (item) => {
  await click("Tools");
  await click(item);
};
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto(
    "http://127.0.0.1:4387/#clip=title=Moon+Cafe&url=https%3A%2F%2Fexample.com",
  );
  await click("Save to list");
  await see("Moon Cafe");
  await menu("Service connections");
  await see("Flight reports");
  await close();
  for (const ext of ["gpx", "kml"]) {
    const sample =
      ext === "gpx"
        ? '<gpx><rte><rtept lat="47" lon="1"><name>Clock Tower</name></rtept></rte></gpx>'
        : "<kml><Placemark><name>Clock Tower</name><Point><coordinates>1,47,0</coordinates></Point></Placemark></kml>";
    await menu("Import CSV, GPX or KML");
    await p.locator("dialog input[type=file]").setInputFiles({
      name: "sample." + ext,
      mimeType: "application/xml",
      buffer: Buffer.from(sample),
    });
    await see("1 rows");
    await click("Import to Saved");
    await see("Clock Tower");
    assert.equal(
      await p.locator(".item").filter({ hasText: "Clock Tower" }).count(),
      1,
    );
  }
  await menu("Tickets & reminders");
  await input("title", "Ticket sale");
  await input("at", "2027-06-04T09:00");
  await click("Add reminder");
  await menu("Tickets & reminders");
  const wait = p.waitForEvent("download");
  await click("Save calendar alert");
  assert(
    readFileSync(await (await wait).path(), "utf8").includes("BEGIN:VALARM"),
  );
  await close();
  for (const cost of ["300", "280"]) {
    await menu("Find fares & compare prices");
    await p.getByLabel("From", { exact: true }).fill("JFK");
    await p.getByLabel("To", { exact: true }).fill("LHR");
    await input("title", "Demo fare");
    await input("amount", cost);
    await input("extras", "10");
    await input("terms", "Economy, no bags");
    await input("penalty", "5");
    await click("Save price");
  }
  await menu("Find fares & compare prices");
  await see(/Potential savings after switching costs.*15/);
  await close();
  await menu("Import email, image or PDF");
  await p
    .locator("dialog textarea")
    .first()
    .fill(
      "Flight AB42 JFK → LHR\nConfirmation code: TEST01\n2027-06-12 9:00 PM - 2027-06-13 9:00 AM\nTotal paid: $1,000.15",
    );
  await click("Review new reservation");
  assert.equal(await p.locator("dialog [name=origin]").inputValue(), "JFK");
  assert.equal(await p.locator("dialog [name=amount]").inputValue(), "1000.15");
  await close();
  for (const item of [
    "Discover nearby & compare weeks",
    "Road trip planner",
    "Visited places map",
    "Navigate the day",
    "Reuse stops & packing",
    "Make a photo book",
    "Create a place guide",
    "Group planning",
    "Trip assistant",
  ]) {
    await menu(item);
    await p.locator("dialog").waitFor();
    await close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Clipping, GPX/KML deduplication, calendar alarms, net price history, receipt draft and travel panels passed.",
  );
} finally {
  await b.close();
}
