import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
const folder = mkdtempSync(join(tmpdir(), "wayfare-personal-"));
const done = join(folder, "Copy.html");
let stage = "startup";
const failures = [];
async function open(file) {
  const ctx = await b.newContext({ offline: true, acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) failures.push("unexpected remote request");
  });
  p.on("pageerror", () => failures.push("page error"));
  await p.goto(pathToFileURL(file).href);
  const btn = (n) =>
    p.getByRole("button", { name: n, exact: true }).first().click();
  const see = async (n) => await p.getByText(n).first().waitFor();
  const close = () => p.keyboard.press("Escape");
  await see(/\d+ days/);
  return { p, btn, see, close };
}
try {
  const { p, btn, see, close } = await open(process.argv[2]);
  stage = "wallet";
  await btn("Wallet");
  await see("Reveal confirmation codes");
  await btn("Files");
  await p.getByText("Ready offline", { exact: true }).first().waitFor();
  await btn("Notes");
  await p.locator("dialog input[name=name]").fill("Offline test");
  await p.locator("dialog textarea[name=value]").fill("Portable copy check");
  await btn("Save to wallet");
  await see("Saved locally");
  await p.reload();
  await btn("Wallet");
  await btn("Notes");
  await see("Portable copy check");
  await close();
  stage = "local map";
  await btn("Layers");
  await p.getByLabel("Browse offline maps").selectOption("0");
  await p
    .locator(".geo")
    .filter({ hasText: /Paris|La Seine|ARR\.|SAINT-GERMAIN/i })
    .first()
    .waitFor();
  stage = "offline search";
  await btn("Add a stop");
  await p.locator("dialog input").first().fill("London");
  await p
    .locator("dialog")
    .getByText("London", { exact: false })
    .first()
    .waitFor();
  await close();
  stage = "download";
  await btn("Offline app & downloads");
  await see(/\d+ of \d+ documents readable/);
  const event = p.waitForEvent("download");
  await btn("Download offline app with this trip");
  const d = await event;
  await d.saveAs(done);
  stage = "separate profile";
  const copy = await open(done);
  await copy.btn("Wallet");
  await copy.btn("Notes");
  await copy.see("Portable copy check");
  await copy.btn("Files");
  await copy.p.getByText("Ready offline", { exact: true }).first().waitFor();
  await copy.close();
  await copy.p.setViewportSize({ width: 390, height: 844 });
  await copy.btn("More");
  await copy.btn("Travel wallet");
  await copy.see("Reveal confirmation codes");
  assert.deepEqual(failures, []);
  console.log(
    "Offline launch, local files, wallet persistence, Paris map, place lookup, downloadable HTML, mobile wallet, no network requests and isolated restore passed.",
  );
} catch (e) {
  console.log("Failure at " + stage + " · " + e.name, failures);
  process.exitCode = 1;
} finally {
  await b.close();
  rmSync(folder, { recursive: true, force: true });
}
