import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const source = readFileSync(
  new URL("../extension/popup.js", import.meta.url),
  "utf8",
);
test("Chrome clipper strips query and fragment, keeps Unicode and literal plus signs, and only drafts on request", async () => {
  const values = {},
    nav = [];
  const document = {
    getElementById(id) {
      return (values[id] ??= {
        value: "",
        addEventListener(k, fn) {
          this[k] = fn;
        },
      });
    },
  };
  const chrome = {
    tabs: {
      query: async () => [
        {
          id: 8,
          title: "Café + mirador",
          url: "https://example.org/paris?session=secret#extra",
        },
      ],
      create: async ({ url }) => nav.push(url),
    },
    scripting: { executeScript: async ({ func }) => [{ result: func() }] },
  };
  runInNewContext(source, {
    document,
    chrome,
    URL,
    URLSearchParams,
    window: { getSelection: () => "lunch + dinner & walk", close() {} },
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(nav.length, 0);
  assert.equal(values.url.value, "https://example.org/paris");
  values.mac.click({});
  const draft = new URL(values.mac.href);
  assert.equal(draft.protocol, "wayfare-personal:");
  assert.equal(draft.hostname, "clip");
  assert.equal(draft.search.includes("+"), false);
  assert.equal(draft.searchParams.get("title"), "Café + mirador");
  assert.equal(draft.searchParams.get("memo"), "lunch + dinner & walk");
  await values.send.onclick();
  assert.ok(nav[0].startsWith("http://127.0.0.1:4387/#clip="));
  assert.deepEqual(
    [...new URLSearchParams(new URL(nav[0]).hash.slice(6))],
    [...draft.searchParams],
  );
  values.url.value = "file:///test";
  let blocked = false;
  values.mac.click({
    preventDefault() {
      blocked = true;
    },
  });
  assert.ok(blocked);
  await values.send.onclick();
  assert.equal(nav.length, 1);
});
