import React, { useState, useRef, useEffect } from "react";
import { service } from "./TravelUI";
import PostalMime from "postal-mime";
const scope = "https://www.googleapis.com/auth/gmail.readonly";
const api = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
let loading: Promise<void> | undefined;
function identity() {
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.onload = () => resolve();
      s.onerror = () => {
        loading = undefined;
        reject(Error("Unable to load Google sign-in."));
      };
      document.head.appendChild(s);
    });
  return loading;
}
export function MailPicker({ write }: { write: (v: string) => void }) {
  const [q, query] = useState(
      "newer_than:1y {subject:itinerary subject:confirmation subject:reservation}",
    ),
    [rows, set] = useState<any[]>([]),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [client, ready] = useState<any>(),
    [active, toggle] = useState(false);
  const session = useRef(""),
    requests = useRef(new AbortController()),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      requests.current.abort();
      session.current = "";
    };
  }, []);
  const stop = () => {
    requests.current.abort();
    requests.current = new AbortController();
    const secret = session.current;
    session.current = "";
    toggle(false);
    set([]);
    lock(false);
    if (secret)
      (window as any).google.accounts.oauth2.revoke(secret, (result: any) =>
        say(
          result.success
            ? "Access revoked. Saved copies stay in the trip."
            : "Session cleared. Review access in your Google account.",
        ),
      );
  };
  const run = async (fn: () => Promise<void>) => {
    lock(true);
    say("");
    try {
      await fn();
    } catch (e: any) {
      say(e.name === "AbortError" ? "Stopped." : e.message);
    } finally {
      lock(false);
    }
  };
  const prepare = () =>
    run(async () => {
      let id = (await service("capabilities")).gmailClient;
      if (!id)
        throw Error(
          "Gmail is not configured on this server. You can open an exported email above.",
        );
      await identity();
      const oauth = (window as any).google.accounts.oauth2;
      const c = oauth.initTokenClient({
        client_id: id,
        scope,
        include_granted_scopes: false,
        error_callback: () => say("Authorization closed or unavailable."),
        callback: (r: any) => {
          if (!live.current) return;
          if (r.error || !oauth.hasGrantedAllScopes(r, scope))
            return say("Read access was not granted.");
          session.current = r.access_token;
          toggle(true);
          say("Connected for this window. You can now search Gmail.");
        },
      });
      ready(c);
    });
  async function get(path: string) {
    const token = session.current;
    if (!token) throw Error("Reconnect to Gmail.");
    let response = await fetch(api + path, {
      headers: { Authorization: "Bearer " + token },
      signal: requests.current.signal,
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (response.status === 401) {
      session.current = "";
      toggle(false);
      set([]);
      throw Error("Session expired. Reconnect to continue.");
    }
    if (!response.ok) throw Error("Gmail could not complete this request.");
    const body = await response.json();
    if (session.current !== token) throw Error("Session closed.");
    return body;
  }
  const search = () =>
    run(async () => {
      set([]);
      const result = await get("?maxResults=8&q=" + encodeURIComponent(q));
      const list = [];
      for (const { id } of result.messages || []) {
        const r = await get(
          "/" +
            encodeURIComponent(id) +
            "?format=metadata&metadataHeaders=Subject&metadataHeaders=Date",
        );
        const h = (k: string) =>
          r.payload?.headers?.find((x: any) => x.name.toLowerCase() === k)
            ?.value || "";
        list.push({ id, subject: h("subject"), date: h("date") });
      }
      if (!list.length) say("No matches. Try another search.");
      if (session.current) set(list);
    });
  const open = (id: string) =>
    run(async () => {
      const r = await get("/" + encodeURIComponent(id) + "?format=raw");
      if (!r.raw || r.raw.length > 14e6)
        throw Error("Choose a smaller message or paste its text.");
      const bytes = Uint8Array.from(
        atob(r.raw.replaceAll("-", "+").replaceAll("_", "/")),
        (c) => c.charCodeAt(0),
      );
      const m = await PostalMime.parse(bytes);
      if (!session.current) return;
      write(
        [m.subject, m.text || m.html?.replace(/<[^>]+>/g, " ")]
          .filter(Boolean)
          .join("\n"),
      );
      say("Draft ready below. Attach any ticket files separately.");
    });
  return (
    <details className="options">
      <summary>Optional Gmail search</summary>
      <div className="stack">
        <small>
          Google’s read-only permission covers the entire mailbox. Wayfare
          retrieves up to eight matching subject lines and dates per search and
          reads a message only when you select it. No background sync. Tokens
          stay in memory while this panel is open. Revoke access here before
          leaving or in your Google account.
        </small>
        {!active ? (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => (client ? client.requestAccessToken() : prepare())}
          >
            {client ? "Connect Google account" : "Prepare Gmail sign-in"}
          </button>
        ) : (
          <>
            <input
              aria-label="Gmail search"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <button
              className="secondary"
              disabled={busy || !q.trim()}
              onClick={search}
            >
              Search Gmail
            </button>
            {rows.map((r) => (
              <button
                key={r.id}
                className="item"
                disabled={busy}
                onClick={() => open(r.id)}
              >
                <span>
                  {r.subject}
                  <small>{r.date}</small>
                </span>
              </button>
            ))}
            <button className="text" onClick={stop}>
              Disconnect and revoke Gmail access
            </button>
          </>
        )}
        {msg && <small>{msg}</small>}
      </div>
    </details>
  );
}
