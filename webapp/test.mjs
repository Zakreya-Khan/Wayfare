import { chromium, webkit } from "playwright";
import {
  X509Certificate,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { spawn, execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  cpSync,
  readFileSync,
  writeFileSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
process.umask(0o077);
const root = mkdtempSync(join(tmpdir(), "wayfare-home-test-"));
const file = (name) => join(root, name);
const stage = join(homedir(), "Library/Application Support/Wayfare Mobile");
const data = file("library");
const library = () => JSON.parse(readFileSync(join(data, "Library.json")));
const initial = join(homedir(), "Library/Application Support/Wayfare Personal");
const engine = process.argv[2] === "webkit" ? webkit : chromium;
const port = engine === webkit ? 49357 : 49356;
const url = "https://127.0.0.1:" + port + "/";
const code = randomBytes(8).toString("hex").toUpperCase();
const hash = (s) => createHash("sha256").update(s).digest("hex");
let server,
  ctx,
  step = "server",
  page;
const errors = [];
try {
  for (const f of ["server.mjs", "validate.mjs", "exchange"])
    cpSync(join(stage, f), file(f));
  symlinkSync(join(stage, "site"), file("site"));
  const db = JSON.parse(readFileSync(join(initial, "Library.json")));
  assert.equal(db.trips.length, 1);
  cpSync(join(initial, "Library.json"), join(data, "Library.json"));
  for (const f of db.trips[0].files) {
    const path = hash("file:" + f.id) + ".data";
    cpSync(join(initial, path), join(data, path));
  }
  writeFileSync(
    file("settings.json"),
    JSON.stringify({ port, host: "127.0.0.1" }),
  );
  writeFileSync(
    file("enroll.json"),
    JSON.stringify({ hash: hash(code), until: Date.now() / 1000 + 900 }),
  );
  execFileSync(
    "/opt/homebrew/opt/openssl@3/bin/openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:P-256",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-nodes",
      "-days",
      "1",
      "-keyout",
      file("server.key"),
      "-out",
      file("server.pem"),
    ],
    { stdio: "ignore" },
  );
  async function start() {
    server = spawn(process.execPath, [file("server.mjs"), data], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    server.stderr.on("data", (v) =>
      console.log("Local helper", v.toString().slice(0, 120)),
    );
    for (let i = 0; i < 35; i++) {
      try {
        execFileSync(
          "/usr/bin/curl",
          [
            "--noproxy",
            "*",
            "--cacert",
            file("server.pem"),
            "-fsS",
            url + "manifest.webmanifest",
          ],
          { stdio: "ignore" },
        );
        return;
      } catch {
        await sleep(100);
      }
    }
    throw Error("server unavailable");
  }
  async function stop() {
    if (server && server.exitCode === null && !server.killed) {
      const done = new Promise((r) => server.once("exit", r));
      server.kill();
      await done;
    }
  }
  await start();
  const pin = createHash("sha256")
    .update(
      new X509Certificate(readFileSync(file("server.pem"))).publicKey.export({
        format: "der",
        type: "spki",
      }),
    )
    .digest("base64");
  ctx = await engine.launchPersistentContext(file("browser"), {
    ...(engine === chromium
      ? {
          channel: "chrome",
          args: ["--ignore-certificate-errors-spki-list=" + pin],
        }
      : {}),
    headless: true,
    ignoreHTTPSErrors: engine === webkit,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  page = ctx.pages()[0] || (await ctx.newPage());
  page.on("pageerror", (err) => errors.push(err.name));
  page.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      /Content Security|Content-Security|Refused to execute/.test(msg.text())
    )
      errors.push(msg.text().slice(0, 75));
  });
  page.setDefaultTimeout(9500);
  const btn = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const see = (name) => page.getByText(name).first().waitFor();
  step = "Safari entry";
  await page.goto(url);
  await see("Open the Wayfare icon");
  const denied = await page.evaluate(async () => {
    const send = (endpoint, payload) =>
      fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Wayfare-Mobile": "1",
        },
        body: JSON.stringify(payload),
      }).then((r) => r.status);
    return Promise.all([
      send("/exchange", { read: true }),
      send("/pair", { code: "A".repeat(16) }),
      fetch("/Library.json").then((r) => r.status),
    ]);
  });
  assert.deepEqual(denied, [401, 401, 404]);
  await see("Planner cached");
  step = "Home Screen";
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", {
      value: true,
      configurable: true,
    }),
  );
  await page.reload();
  await see("New iPhone code");
  await page.locator("#homeCode").fill(code);
  await btn("Pair with Mac");
  await see(db.trips[0].days.length + " days");
  assert.ok(!existsSync(file("enroll.json")));
  step = "verify receipt copies";
  const matched = await page.evaluate(async () => {
    const idb = await new Promise((resolve) => {
      const o = indexedDB.open("keyval-store");
      o.onsuccess = () => resolve(o.result);
    });
    const get = (key) =>
      new Promise((resolve) => {
        const r = idb.transaction("keyval").objectStore("keyval").get(key);
        r.onsuccess = () => resolve(r.result);
      });
    const t = (await get("wayfare.workspaces.v1")).trips[0];
    return {
      bookings: t.bookings.length,
      costs: t.costs.length,
      hashes: await Promise.all(
        t.files.map(async (f) => [
          f.id,
          Array.from(
            new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                await (await get("file:" + f.id)).arrayBuffer(),
              ),
            ),
          )
            .map((x) => x.toString(16).padStart(2, "0"))
            .join(""),
        ]),
      ),
    };
  });
  assert.equal(matched.bookings, db.trips[0].bookings.length);
  assert.equal(matched.costs, db.trips[0].costs.length);
  assert.equal(matched.hashes.length, db.trips[0].files.length);
  for (const [id, h] of matched.hashes)
    assert.equal(
      h,
      hash(
        Buffer.from(
          JSON.parse(readFileSync(join(data, hash("file:" + id) + ".data")))
            .data,
          "base64",
        ),
      ),
    );
  console.log(
    "Install, restricted access, pairing and byte-identical attachments passed",
  );
  step = "offline cold launch";
  await stop();
  await page.reload();
  await see(db.trips[0].days.length + " days");
  await btn("More");
  await btn("Travel wallet");
  await btn("Notes");
  await page.locator("dialog input[name=name]").fill("Offline edit");
  await page
    .locator("dialog textarea[name=value]")
    .fill("Stored without a Mac");
  await btn("Save to wallet");
  await sleep(400);
  await page.reload();
  await btn("More");
  await btn("Travel wallet");
  await btn("Notes");
  await see("Stored without a Mac");
  await page.keyboard.press("Escape");
  step = "auto send";
  await start();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  async function until(test) {
    for (let i = 0; i < 100; i++) {
      if (test()) return;
      await sleep(150);
    }
    throw Error("Timed out");
  }
  await until(() =>
    library().trips[0].wallet?.some((v) => v.value === "Stored without a Mac"),
  );
  await sleep(700);
  step = "receive from Mac";
  const changed = library();
  changed.trips[0].wallet.push({
    id: randomUUID(),
    name: "Mac change",
    value: "Received from Mac",
  });
  changed.revision = randomUUID();
  writeFileSync(join(data, "Library.json"), JSON.stringify(changed));
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await see("Updated from Mac");
  await btn("More");
  await btn("Travel wallet");
  await btn("Notes");
  await see("Received from Mac");
  await page.keyboard.press("Escape");
  step = "conflicting edits";
  await stop();
  await btn("More");
  await btn("Travel wallet");
  await btn("Notes");
  await page.locator("dialog input[name=name]").fill("Phone draft");
  await page
    .locator("dialog textarea[name=value]")
    .fill("Conflicting phone edit");
  await btn("Save to wallet");
  await sleep(400);
  const other = library();
  other.revision = randomUUID();
  other.trips[0].notes = "Conflicting Mac edit";
  writeFileSync(join(data, "Library.json"), JSON.stringify(other));
  await start();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await until(() => library().trips.length === 2);
  assert.equal(library().trips[0].notes, "Conflicting Mac edit");
  assert.ok(
    library().trips[1].wallet.some((v) => v.value === "Conflicting phone edit"),
  );
  await sleep(700);
  step = "revocation";
  rmSync(file("access.hash"));
  await btn("More");
  await btn("Mac sync & offline access");
  await btn("Sync now");
  await see("Pair again");
  await see(
    db.trips[0].files.length +
      " of " +
      db.trips[0].files.length +
      " documents readable",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Server-off reload, persistent edits and automatic upload and download passed in " +
      engine.name(),
  );
} catch (e) {
  console.error(
    "Failed at",
    step,
    e.name,
    e.message.slice(0, 180),
    errors.slice(0, 3),
  );
  if (page)
    console.error(
      "Availability",
      await page
        .evaluate(() => [
          !!navigator.serviceWorker,
          !!window.caches,
          !!navigator.serviceWorker?.controller,
          document.querySelector(".homeWelcome footer")?.textContent,
          document.querySelector(".homeWelcome [role=alert]")?.textContent,
        ])
        .catch(() => []),
    );
  process.exitCode = 1;
} finally {
  if (ctx) await ctx.close();
  if (server && !server.killed) server.kill();
  rmSync(root, { recursive: true, force: true });
}
