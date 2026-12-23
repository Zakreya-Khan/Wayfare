import { createServer } from "node:https";
import { networkInterfaces, homedir } from "node:os";
import { execFile } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { validate } from "./validate.mjs";
process.umask(0o077);
const root = import.meta.dirname,
  file = (name) => join(root, name);
const read = (name) => readFileSync(file(name)),
  config = JSON.parse(read("settings.json"));
const { host, port } = config,
  origin = "https://" + host + ":" + port;
const library =
  process.argv[2] ||
  join(homedir(), "Library/Application Support/Wayfare Personal");
const testing = !!process.argv[2],
  max = 48 * 1024 * 1024;
const options = {
  key: read("server.key"),
  cert: read("server.pem"),
  minVersion: "TLSv1.2",
  requestTimeout: 25000,
  headersTimeout: 8000,
};
const digest = (s) => createHash("sha256").update(s).digest("hex");
const same = (a, b) =>
  typeof b === "string" &&
  /^[\da-f]{64}$/.test(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
function save(name, data) {
  writeFileSync(file(name + ".tmp"), data, { mode: 0o600 });
  renameSync(file(name + ".tmp"), file(name));
}
const index = read("site/index.html").toString();
if (!index.includes('name="wayfare-pwa"'))
  throw Error("Missing web app marker");
const js = index.match(
  /<script type="module" crossorigin>([\s\S]*?)<\/script>/,
)[1];
const policy =
  "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'sha256-" +
  createHash("sha256").update(js.replace(/\r\n?/g, "\n")).digest("base64") +
  "'; style-src 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org; font-src 'self' data:; worker-src 'self' blob:; manifest-src 'self'; frame-src 'self' blob:; connect-src 'self' https://photon.komoot.io https://routing.openstreetmap.de https://api.open-meteo.com https://api.frankfurter.app https://api.frankfurter.dev";
const headers = {
  "Content-Security-Policy": policy,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
};
const assets = new Map();
for (const [name, type] of Object.entries({
  "index.html": "text/html; charset=utf-8",
  "sw.js": "text/javascript",
  "manifest.webmanifest": "application/manifest+json",
  "icon.svg": "image/svg+xml",
  "icon-192.png": "image/png",
  "icon-512.png": "image/png",
  "maskable.png": "image/png",
})) {
  const bytes = read("site/" + name);
  assets.set("/" + name, {
    bytes,
    type,
    gzip: bytes.length > 100000 ? gzipSync(bytes, { level: 3 }) : null,
  });
}
assets.set("/", assets.get("/index.html"));
const attempts = new Map();
let running = false;
function mobile(packet) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file("exchange"),
      [library],
      { timeout: 25000, maxBuffer: max, encoding: "buffer" },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      },
    );
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(packet));
  });
}
function validToken(req) {
  const token = req.headers.authorization?.match(
    /^Bearer ([a-f0-9]{64})$/,
  )?.[1];
  return (
    !!token &&
    existsSync(file("access.hash")) &&
    same(digest(token), read("access.hash").toString())
  );
}
function validatePacket(packet) {
  if (packet.read === true) return { read: true };
  if (typeof packet.probe === "string") return { probe: packet.probe };
  const { v, trips, trash, files, base, routes } = packet;
  if (
    v !== 1 ||
    !Array.isArray(trips) ||
    !trips.length ||
    !Array.isArray(trash) ||
    !files ||
    !base ||
    typeof base !== "object"
  )
    throw Error();
  const all = new Map();
  for (const t of [...trips, ...trash]) {
    validate(t);
    for (const f of t.files) {
      const content = files[f.id];
      if (typeof content !== "string") throw Error();
      const stored = JSON.parse(content);
      if (
        typeof stored.data !== "string" ||
        Buffer.from(stored.data, "base64").length !== f.size
      )
        throw Error();
      all.set(f.id, content);
    }
  }
  const clean = { v, trips, trash, files: Object.fromEntries(all), base };
  if (
    routes &&
    JSON.stringify(routes).length < 2e6 &&
    !Object.hasOwn(routes, "__proto__")
  )
    clean.routes = routes;
  return clean;
}
const numeric = (s) => s.split(".").reduce((n, x) => (n << 8) + Number(x), 0);
function handler(ip, mask) {
  return async (req, res) => {
    const send = (status, data = {}) => {
      const body = Buffer.isBuffer(data)
        ? data
        : Buffer.from(JSON.stringify(data));
      res.writeHead(status, {
        ...headers,
        "Content-Type": "application/json",
        "Content-Length": body.length,
      });
      res.end(body);
    };
    try {
      const remote = req.socket.remoteAddress;
      if (
        !remote ||
        ((numeric(remote) ^ numeric(ip)) & numeric(mask)) !== 0 ||
        req.headers.host?.toLowerCase() !== host + ":" + port
      )
        return send(403);
      const location = new URL(req.url, origin);
      if (location.origin !== origin) return send(403);
      if (req.method === "GET" || req.method === "HEAD") {
        const asset = assets.get(location.pathname);
        if (!asset) return send(404);
        const zipped =
          asset.gzip && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
        const bytes = zipped ? asset.gzip : asset.bytes;
        res.writeHead(200, {
          ...headers,
          "Content-Type": asset.type,
          "Content-Length": bytes.length,
          Vary: "Accept-Encoding",
          ...(zipped ? { "Content-Encoding": "gzip" } : {}),
        });
        return res.end(req.method === "HEAD" ? undefined : bytes);
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json" ||
        req.headers["x-wayfare-mobile"] !== "1"
      )
        return send(403);
      const pair = location.pathname === "/pair";
      if (!pair && location.pathname !== "/exchange") return send(404);
      if (!pair && !validToken(req)) return send(401);
      const limit = pair ? 256 : max;
      if (Number(req.headers["content-length"]) > limit) return send(413);
      let chunks = [],
        total = 0;
      for await (const bytes of req) {
        total += bytes.length;
        if (total > limit) return send(413);
        chunks.push(bytes);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (pair) {
        const recent = (attempts.get(remote) || []).filter(
          (t) => Date.now() - t < 60000,
        );
        if (recent.length >= 10) return send(429);
        attempts.set(remote, [...recent, Date.now()]);
        if (!existsSync(file("enroll.json"))) return send(401);
        const issued = JSON.parse(read("enroll.json"));
        if (
          !(issued.until > Date.now() / 1000) ||
          !/^[A-F0-9]{16}$/.test(body.code) ||
          !same(digest(body.code), issued.hash)
        )
          return send(401);
        unlinkSync(file("enroll.json"));
        const token = randomBytes(32).toString("hex");
        save("access.hash", digest(token));
        save("activity.json", JSON.stringify({ paired: Date.now() }));
        return send(200, { token });
      }
      if (!validToken(req)) return send(401);
      if (running) return send(409);
      const packet = validatePacket(body);
      running = true;
      try {
        const bytes = await mobile(packet);
        if (!validToken(req)) return send(401);
        const stats = JSON.parse(bytes);
        if (stats.current !== false)
          save(
            "activity.json",
            JSON.stringify({ at: Date.now(), conflicts: stats.conflicts || 0 }),
          );
        return send(200, bytes);
      } catch (e) {
        return send(e.code === 10 ? 409 : e.code === 11 ? 413 : 422);
      } finally {
        running = false;
      }
    } catch {
      return send(400);
    }
  };
}
const active = new Map();
function listen() {
  const targets = new Map();
  for (const [iface, infos] of Object.entries(networkInterfaces())) {
    if (!(testing ? iface === "lo0" : /^en\d+$/.test(iface))) continue;
    for (const ip of infos)
      if (
        ip.family === "IPv4" &&
        (testing
          ? ip.address === "127.0.0.1"
          : /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address))
      )
        targets.set(ip.address, ip.netmask);
  }
  for (const [ip, { server, mask }] of active)
    if (targets.get(ip) !== mask) {
      server.close();
      server.closeAllConnections();
      active.delete(ip);
    }
  for (const [ip, mask] of targets)
    if (!active.has(ip)) {
      const server = createServer(options, handler(ip, mask));
      server.maxConnections = 24;
      active.set(ip, { server, mask });
      server.on("error", () => {
        active.delete(ip);
        server.close();
      });
      server.listen(port, ip);
    }
}
listen();
setInterval(listen, 10000);
setInterval(() => attempts.clear(), 300000);
