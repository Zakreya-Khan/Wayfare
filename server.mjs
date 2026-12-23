import { createVault } from "./vault.mjs";
import { provider } from "./providers.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
const id = () => randomBytes(24).toString("hex");
export function makeServer(onImport) {
  const rooms = new Map();
  let vault;
  const remote = process.env.WAYFARE_ORIGIN;
  if (remote && !/^https:\/\/[^/]+$/.test(remote))
    throw Error("Set an HTTPS origin without a trailing slash.");
  const requests = new Map();
  const importArg = process.argv.indexOf("--import");
  let pending =
    !remote && importArg > 0 && process.argv[importArg + 1]
      ? {
          path: resolve(process.argv[importArg + 1]),
          token: id(),
          expires: Date.now() + 180000,
        }
      : null;
  if (pending && onImport) onImport(pending.token);
  if (pending && !process.argv.includes("--open"))
    console.log(
      "Private one-time import URL http://127.0.0.1:" +
        (process.env.PORT || 4387) +
        "/#restore=" +
        pending.token,
    );
  return http.createServer(async (req, res) => {
    const { url, method, headers: h } = req;
    const send = (status, data, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Frame-Options": "SAMEORIGIN",
      });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    };
    const fail = (status) =>
      send(status, {
        error:
          status === 404 ? "Link unavailable or expired." : "Request rejected.",
      });
    if (
      remote
        ? "https://" + h.host !== remote
        : !/^127\.0\.0\.1:\d+$/.test(h.host || "") &&
          !/^localhost:\d+$/.test(h.host || "")
    )
      return fail(400);
    if (h.origin && h.origin !== (remote || "http://" + h.host))
      return fail(403);
    try {
      if (url === "/api/local-import") {
        if (
          method !== "POST" ||
          !pending ||
          Date.now() > pending.expires ||
          h.origin !== "http://" + h.host ||
          h["x-wayfare-import"] !== pending.token
        )
          return fail(404);
        const { path } = pending;
        pending = null;
        if (!path.toLowerCase().endsWith(".zip")) return fail(400);
        return send(200, await readFile(path), "application/zip");
      }
      const files = {
        "/": ["index.html", "text/html; charset=utf-8"],
        "/index.html": ["index.html", "text/html; charset=utf-8"],
        "/sw.js": ["sw.js", "text/javascript"],
        "/manifest.webmanifest": [
          "manifest.webmanifest",
          "application/manifest+json",
        ],
        "/icon.svg": ["icon.svg", "image/svg+xml"],
        "/icon-192.png": ["icon-192.png", "image/png"],
        "/icon-512.png": ["icon-512.png", "image/png"],
        "/maskable.png": ["maskable.png", "image/png"],
      };
      if (
        (method === "GET" || method === "HEAD") &&
        Object.hasOwn(files, url)
      ) {
        const [name, type] = files[url];
        return send(
          200,
          await readFile(new URL("./dist/" + name, import.meta.url)),
          type,
        );
      }
      if (url === "/api/ready") return send(200, { app: "Wayfare" });
      if (!url.startsWith("/api/")) return fail(404);
      if (
        method === "POST" &&
        [
          "vault",
          "pricing",
          "status",
          "scan",
          "assistant",
          "capabilities",
        ].includes(url.slice(5))
      ) {
        if (
          h["x-wayfare"] !== "1" ||
          !h["content-type"]?.includes("application/json")
        )
          return fail(403);
        const action = url.slice(5);
        if (remote && action !== "vault" && action !== "capabilities")
          return fail(403);
        let max = action === "vault" ? 29e6 : action === "scan" ? 14e6 : 32000;
        let raw = "";
        req.setEncoding("utf8");
        for await (let chunk of req) {
          raw += chunk;
          if (raw.length > max) return fail(413);
        }
        const body = JSON.parse(raw);
        try {
          if (action === "vault") {
            if (
              remote &&
              body.action === "register" &&
              (!process.env.WAYFARE_INVITE ||
                body.invite !== process.env.WAYFARE_INVITE)
            )
              throw Error("Private registration requires an invitation code.");
            return send(200, await (vault ??= createVault())(body, req, res));
          }
          if (action !== "capabilities") {
            const recent = (requests.get(action) || []).filter(
              (s) => s > Date.now() - 60000,
            );
            if (recent.length >= 12) return fail(429);
            requests.set(action, [...recent, Date.now()]);
          }
          return send(200, await provider(action, body));
        } catch (e) {
          return send(400, {
            error: /SQLITE|UNIQUE constraint|database|fetch failed/i.test(
              e.message,
            )
              ? "Service unavailable. Check setup and retry."
              : e.message.slice(0, 160),
          });
        }
      }
      if (!url.startsWith("/api/rooms")) return fail(404);
      if (h["x-wayfare"] !== "1") return fail(403);
      for (let [k, v] of rooms) if (v.expires < Date.now()) rooms.delete(k);
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 300000) return fail(413);
      }
      let data = body ? JSON.parse(body) : {};
      const project = (data) => {
        const text = (v, max) => {
          if (typeof v !== "string" || v.length > max)
            throw Error("Check value");
          return v;
        };
        if (!Array.isArray(data.days) || data.days.length > 366)
          throw Error("Check days");
        return {
          title: text(data.title, 200),
          days: data.days.map((d) => ({
            heading: text(d.heading, 140),
            stops: d.stops.map((s) => ({
              name: text(s.name, 500),
              time: text(s.time, 200),
              address: text(s.address, 1000),
            })),
          })),
        };
      };
      if (method === "POST" && url === "/api/rooms") {
        if (rooms.size >= 100) return fail(429);
        const key = id(),
          owner = id(),
          expires = Date.now() + 86400000;
        rooms.set(key, { plan: project(data), owner, expires, comments: [] });
        return send(201, { key, owner, expires });
      }
      const key = url.split("/")[3],
        room = rooms.get(key);
      if (!room) return fail(404);
      if (method === "GET")
        return send(200, {
          plan: room.plan,
          expires: room.expires,
          comments: room.comments,
        });
      if (method === "POST" && url.endsWith("/comments")) {
        if (
          !data.name?.trim() ||
          !data.body?.trim() ||
          data.name.length > 60 ||
          data.body.length > 800 ||
          room.comments.length >= 200
        )
          return fail(400);
        room.comments.unshift({
          id: id(),
          name: data.name.trim(),
          body: data.body.trim(),
          at: Date.now(),
        });
        return send(201, { saved: true });
      }
      if (h.authorization !== "Bearer " + room.owner) return fail(403);
      if (method === "PUT") {
        room.plan = project(data);
        return send(200, { saved: true });
      }
      if (method === "DELETE") {
        rooms.delete(key);
        return send(200, { removed: true });
      }
      return fail(405);
    } catch {
      return fail(400);
    }
  });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const envPath = fileURLToPath(new URL("./.env", import.meta.url));
  try {
    process.loadEnvFile(envPath);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  let port = Number(process.env.PORT || 4387),
    base = "http://127.0.0.1:" + port;
  let token = "";
  const launch = (existing = false) => {
    console.log("Wayfare is ready at " + base);
    if (process.argv.includes("--open") && process.platform === "darwin")
      spawn(
        "open",
        [
          ...(process.argv.includes("--chrome") ? ["-a", "Google Chrome"] : []),
          base + (!existing && token ? "/#restore=" + token : ""),
        ],
        { stdio: "ignore" },
      );
  };
  let server = makeServer((value) => (token = value));
  server.on("error", async (e) => {
    if (e.code === "EADDRINUSE") {
      try {
        if (
          (
            await (
              await fetch(base + "/api/ready", { redirect: "error" })
            ).json()
          ).app === "Wayfare"
        )
          return launch(true);
      } catch {}
    }
    console.error("Cannot start Wayfare. " + e.message);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", launch);
}
