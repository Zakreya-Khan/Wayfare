import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const hash = promisify(scrypt),
  key = () => randomBytes(24).toString("hex"),
  digest = (v) => createHash("sha256").update(v).digest("hex");
export function createVault(
  path = process.env.WAYFARE_DATA ||
    join(homedir(), "Library", "Application Support", "Wayfare"),
) {
  mkdirSync(path, { mode: 0o700, recursive: true });
  const db = new DatabaseSync(join(path, "trips.sqlite"));
  db.exec(`CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT, secret BLOB);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user TEXT, expires INTEGER);
 CREATE TABLE IF NOT EXISTS vault(id TEXT PRIMARY KEY, title TEXT, owner TEXT, rev INTEGER);
 CREATE TABLE IF NOT EXISTS grants(doc TEXT, user TEXT, role TEXT, PRIMARY KEY(doc,user));
 CREATE TABLE IF NOT EXISTS versions(doc TEXT, rev INTEGER, author TEXT, stamp TEXT, payload TEXT, PRIMARY KEY(doc,rev));`);
  const get = (s, ...p) => db.prepare(s).get(...p),
    all = (s, ...p) => db.prepare(s).all(...p),
    run = (s, ...p) => db.prepare(s).run(...p);
  let attempts = new Map();
  return async function access(body, req, res) {
    let { action, id, role, version, title, payload } = body;
    let now = Date.now(),
      cookie =
        (req.headers.cookie || "").match(
          /(?:^|; *)wayfare_sid=([a-f0-9]{48})/,
        )?.[1] || "";
    const set = (v, age) =>
      res.setHeader(
        "Set-Cookie",
        "wayfare_sid=" +
          v +
          "; HttpOnly; SameSite=Strict; Path=/api; Max-Age=" +
          age +
          (process.env.WAYFARE_ORIGIN ? "; Secure" : ""),
      );
    run("DELETE FROM sessions WHERE expires<?", now);
    let user = get(
      "SELECT user FROM sessions WHERE id=?",
      digest(cookie),
    )?.user;
    const name = String(body.name || "")
      .trim()
      .toLowerCase();
    if (action === "logout") {
      run("DELETE FROM sessions WHERE id=?", digest(cookie));
      set("", 0);
      return { user: null };
    }
    if (action === "register" || action === "login") {
      if (
        !/^[a-z0-9_.-]{3,48}$/.test(name) ||
        typeof body.password !== "string" ||
        body.password.length < 12 ||
        body.password.length > 256
      )
        throw Error(
          "Use a 3–48 character username and a passphrase of 12–256 characters.",
        );
      let hits = (attempts.get(name) || []).filter((s) => s > now - 60000);
      if (hits.length >= 6) throw Error("Wait a minute before trying again.");
      attempts.set(name, hits.concat(now));
      let row = get("SELECT * FROM accounts WHERE name=?", name),
        salt = row?.salt || key(),
        secret = await hash(body.password, salt, 64);
      if (action === "register") {
        if (row) throw Error("Username unavailable.");
        run("INSERT INTO accounts VALUES(?,?,?)", name, salt, secret);
      } else if (!row || !timingSafeEqual(secret, row.secret))
        throw Error("Check your username and passphrase.");
      cookie = key();
      user = name;
      set(cookie, 86400);
      run(
        "INSERT INTO sessions VALUES(?,?,?)",
        digest(cookie),
        user,
        now + 86400000,
      );
    }
    if (!user) {
      if (action === "list") return { user: null };
      throw Error("Sign in again.");
    }
    if (action === "deleteAccount") {
      const account = get("SELECT * FROM accounts WHERE name=?", user);
      if (
        typeof body.password !== "string" ||
        body.password.length > 256 ||
        !timingSafeEqual(
          await hash(body.password, account.salt, 64),
          account.secret,
        )
      )
        throw Error("Check your passphrase.");
      if (
        get("SELECT user FROM sessions WHERE id=?", digest(cookie))?.user !==
        user
      )
        throw Error("Sign in again.");
      db.exec("BEGIN IMMEDIATE");
      try {
        run(
          "DELETE FROM versions WHERE doc IN (SELECT id FROM vault WHERE owner=?)",
          user,
        );
        run(
          "DELETE FROM grants WHERE user=? OR doc IN (SELECT id FROM vault WHERE owner=?)",
          user,
          user,
        );
        run("DELETE FROM vault WHERE owner=?", user);
        run("DELETE FROM sessions WHERE user=?", user);
        run("DELETE FROM accounts WHERE name=?", user);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      set("", 0);
      return { user: null };
    }
    const list = () => ({
      user,
      docs: all(
        "SELECT id,title,owner,rev,role FROM vault JOIN grants ON id=doc WHERE user=?",
        user,
      ).map((x) => ({
        ...x,
        access:
          x.owner === user
            ? all(
                "SELECT user,role FROM grants WHERE doc=? AND user<>?",
                x.id,
                user,
              )
            : [],
        history: all(
          "SELECT rev,stamp,author FROM versions WHERE doc=? ORDER BY rev DESC LIMIT 10",
          x.id,
        ),
      })),
    });
    if (["login", "register", "list"].includes(action)) return list();
    const current = () =>
      get(
        "SELECT rev,role,owner FROM vault JOIN grants ON doc=id WHERE id=? AND user=?",
        id,
        user,
      );
    if (action === "create" || action === "push") {
      if (
        typeof payload !== "string" ||
        payload.length > 28e6 ||
        !payload.startsWith("UEsD") ||
        typeof title !== "string" ||
        title.length > 256
      )
        throw Error("Use a valid trip backup under 20 MB compressed.");
      let first = action === "create";
      if (first) id = key();
      let prev = first ? null : current();
      if (!first && !["owner", "editor"].includes(prev?.role))
        throw Error("Editing access required.");
      if (!first && prev.rev !== version)
        throw Error(
          "A newer version exists. Open it as a copy before merging.",
        );
      let rev = first ? 1 : prev.rev + 1;
      db.exec("BEGIN IMMEDIATE");
      try {
        if (first) {
          run("INSERT INTO vault VALUES(?,?,?,?)", id, title, user, rev);
          run("INSERT INTO grants VALUES(?,?,?)", id, user, "owner");
        } else if (
          !run(
            "UPDATE vault SET title=?,rev=? WHERE id=? AND rev=?",
            title,
            rev,
            id,
            version,
          ).changes
        )
          throw Error("Version conflict.");
        run(
          "INSERT INTO versions VALUES(?,?,?,?,?)",
          id,
          rev,
          user,
          new Date().toISOString(),
          payload,
        );
        run("DELETE FROM versions WHERE doc=? AND rev<=?", id, rev - 10);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return { ...list(), saved: { id, rev } };
    }
    if (!id || !current()) throw Error("Trip unavailable.");
    if (action === "pull") {
      let row = get(
        "SELECT payload,rev FROM versions WHERE doc=? AND rev=?",
        id,
        version || current().rev,
      );
      if (!row) throw Error("Version unavailable.");
      return row;
    }
    if (current().owner !== user) throw Error("Owner access required.");
    if (action === "grant") {
      if (
        name === user ||
        !["reader", "editor"].includes(role) ||
        !get("SELECT name FROM accounts WHERE name=?", name)
      )
        throw Error("Choose another registered user.");
      run("INSERT OR REPLACE INTO grants VALUES(?,?,?)", id, name, role);
    } else if (action === "revoke" && name !== user)
      run("DELETE FROM grants WHERE doc=? AND user=?", id, name);
    else if (action === "remove") {
      run("DELETE FROM versions WHERE doc=?", id);
      run("DELETE FROM grants WHERE doc=?", id);
      run("DELETE FROM vault WHERE id=?", id);
    } else throw Error("Unsupported operation.");
    return list();
  };
}
