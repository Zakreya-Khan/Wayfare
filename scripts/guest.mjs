import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" }),
  p = await b.newPage(),
  base = "http://127.0.0.1:4387";
p.setDefaultTimeout(8500);
try {
  await p.goto(base);
  await p.getByText("Share", { exact: true }).click();
  await p.getByText("Local guest board").click();
  await p.getByText("Create board from snapshot").click();
  let url = await p.locator('a[href*="#board"]').getAttribute("href");
  let other = await b.newPage();
  other.setDefaultTimeout(8500);
  await other.goto(url);
  await other.getByText("Eiffel Tower", { exact: true }).waitFor();
  let key = url.split("=")[1];
  let publicBoard = await fetch(base + "/api/rooms/" + key, {
    headers: { "X-Wayfare": "1" },
  });
  let data = await publicBoard.text();
  assert(
    !/EXAMPLE|Sample reservation|"Alex"|Jamie|owner|files|notes/.test(data),
  );
  assert.equal(
    (
      await fetch(base + "/api/rooms/" + key, {
        method: "DELETE",
        headers: { "X-Wayfare": "1" },
      })
    ).status,
    403,
  );
  await other.getByLabel("Your name").fill("Sample traveler");
  await other.getByLabel("Suggestion").fill("How about a river cruise?");
  await other.getByText("Post suggestion").click();
  await p.getByText("How about a river cruise?").waitFor();
  await p.getByText("Revoke link").click();
  await other.getByText("This board has expired or been closed.").waitFor();
  console.log(
    "Guest isolation, public fields, comment delivery and revocation passed",
  );
} finally {
  await b.close();
}
