import { chromium, webkit } from "playwright";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, zipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
process.umask(0o077);
const dir = mkdtempSync(join(tmpdir(), "air-test-"));
const profiles = [],
  errors = [];
const file = process.argv[2],
  src = unzipSync(readFileSync(file)),
  t = JSON.parse(strFromU8(src["trip.json"]));
const url = "http://127.0.0.1:4487/";
const engine = process.argv[3] === "webkit" ? webkit : chromium;
let stage = "start";
async function device(n) {
  const ctx = await engine.launchPersistentContext(join(dir, n), {
    ...(engine === chromium ? { channel: "chrome" } : {}),
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  profiles.push(ctx);
  const page = ctx.pages()[0] || (await ctx.newPage());
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url))
      errors.push("remote request " + new URL(r.url()).hostname);
  });
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
  page.setDefaultTimeout(9000);
  const btn = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const see = (text) => page.getByText(text).first().waitFor();
  const pick = async (f) =>
    page.getByLabel("Choose Wayfare ZIP").setInputFiles(f);
  const confirm = async () => {
    await btn("Import selected trips");
    await see(t.days.length + " days");
    await page.locator(".dropPanel").waitFor({ state: "hidden" });
  };
  const panel = async () => {
    await btn("More");
    await btn("AirDrop & offline access");
    await see("AirDrop sync");
  };
  const change = async (value) => {
    await page.reload();
    await btn("More");
    await btn("Travel wallet");
    await btn("Notes");
    await page.locator("dialog input[name=name]").fill("Offline note");
    await page.locator("dialog textarea[name=value]").fill(value);
    await btn("Save to wallet");
    await page
      .locator(".savestat")
      .filter({ hasText: "Saved locally" })
      .waitFor({ state: "attached" });
    await page.reload();
  };
  const exportFile = async (name) => {
    await panel();
    await btn("Prepare AirDrop file");
    const promise = page.waitForEvent("download");
    await btn("Save ZIP");
    const path = join(dir, name + ".zip");
    await (await promise).saveAs(path);
    await page
      .locator(".dropPanel button:disabled")
      .first()
      .waitFor({ state: "detached" });
    const data = unzipSync(readFileSync(path));
    for (const f of t.files)
      assert(
        Buffer.from(src["files/" + f.id]).equals(
          Buffer.from(data["files/" + f.id] || data["trips/1/files/" + f.id]),
        ),
      );
    return path;
  };
  stage = "install " + n;
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", {
      value: true,
      configurable: true,
    }),
  );
  await page.goto(url);
  await see("Ready offline on this device");
  await ctx.setOffline(true);
  stage = "offline start " + n;
  await page.reload();
  await see("Ready offline on this device");
  stage = "offline import " + n;
  await pick(file);
  await see("New trip");
  await confirm();
  await page.reload();
  await see(t.days.length + " days");
  return { page, btn, see, pick, panel, change, exportFile, confirm };
}
try {
  const a = await device("a"),
    b = await device("b");
  stage = "check duplicate";
  await a.panel();
  await a.pick(file);
  await a.see("Already up to date");
  stage = "transfer edit";
  await a.change("From phone");
  const edit = await a.exportFile("first");
  await b.panel();
  await b.pick(edit);
  await b.see("Incoming update");
  await b.confirm();
  stage = "receipt check";
  const copy = await b.exportFile("copy");
  const read = (p) =>
    JSON.parse(strFromU8(unzipSync(readFileSync(p))["trip.json"]));
  assert.deepEqual(read(copy), read(edit));
  assert(read(copy).wallet.some((r) => r.value === "From phone"));
  stage = "older transfer";
  await b.pick(file);
  await b.see("Older or previously sent copy");
  assert.equal(await b.page.locator(".dropRow select").inputValue(), "keep");
  stage = "conflict";
  await b.change("Mac version");
  await a.change("Phone version");
  const conflicting = await a.exportFile("other");
  await b.panel();
  await b.pick(conflicting);
  await b.see("Different versions");
  assert.equal(await b.page.locator(".dropRow select").inputValue(), "keep");
  await b.page.locator(".dropRow select").selectOption("update");
  await b.confirm();
  stage = "recover previous version";
  await b.panel();
  await b.btn("Review pre-import backup");
  await b.see("Review transfer");
  await b.page.locator(".dropRow select").selectOption("update");
  await b.confirm();
  const recovered = read(await b.exportFile("recovered"));
  assert(recovered.wallet.some((r) => r.value === "Mac version"));
  stage = "corrupt file";
  const bad = unzipSync(readFileSync(file));
  bad["files/" + t.files[0].id][0] ^= 1;
  await b.pick({
    name: "damaged.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(bad)),
  });
  await b.see("Transfer check failed");
  stage = "keep both and send all";
  await b.pick(conflicting);
  await b.see("Review transfer");
  await b.page.locator(".dropRow select").selectOption("copy");
  await b.confirm();
  const both = await b.exportFile("both");
  const allData = unzipSync(readFileSync(both));
  assert.equal(
    JSON.parse(strFromU8(allData["transfer.json"])).records.length,
    2,
  );
  const copyTrip = read(both);
  assert(
    copyTrip.id !== t.id &&
      copyTrip.files.every((f, i) =>
        Buffer.from(allData["files/" + f.id]).equals(
          Buffer.from(src["files/" + t.files[i].id]),
        ),
      ),
  );
  await a.pick(both);
  await a.see("New trip");
  assert.equal(await a.page.locator(".dropRow").count(), 2);
  await a.confirm();
  await a.panel();
  assert.equal(await a.page.getByLabel("Trips to send").inputValue(), "all");
  assert.deepEqual(errors, []);
  console.log(
    engine.name(),
    "passed offline reload, import, duplicate, edit, attachment round trip, stale, conflict, recovery, corruption, no remote requests",
  );
} catch (e) {
  console.error(stage, errors, e.message.slice(0, 360));
  process.exitCode = 1;
} finally {
  for (const ctx of profiles) await ctx.close();
  rmSync(dir, { recursive: true, force: true });
}
