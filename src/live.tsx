import { scheduleCards, projected } from "./travel";
import React, { useEffect, useState } from "react";
import { schedule, dateOf, dateText, type Trip } from "./domain";
import { Users, Copy } from "lucide-react";
const request = async (
  path = "",
  method = "GET",
  body?: any,
  owner?: string,
) => {
  let r = await fetch("/api/rooms" + path, {
    method,
    headers: {
      "X-Wayfare": "1",
      ...(owner ? { Authorization: "Bearer " + owner } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok)
    throw Error(
      r.status === 404
        ? "This board has expired or been closed."
        : "Unable to save. Review the form and try again.",
    );
  return await r.json();
};
function useBoard(key?: string) {
  let [data, setData] = useState<any>(),
    [error, fail] = useState("");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = async () => {
      try {
        let d = await request("/" + key);
        if (alive) {
          setData(d);
          fail("");
        }
      } catch (e: any) {
        if (alive) {
          setData(null);
          fail(e.message);
        }
      }
    };
    load();
    let id = setInterval(load, 4500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [key]);
  return { data, error, setData };
}
function Thread({ board, room, onAccept }: any) {
  let [err, setErr] = useState("");
  return (
    <div className="stack">
      <h3>Suggestions</h3>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          let el = e.currentTarget,
            f = new FormData(el);
          try {
            await request("/" + room.key + "/comments", "POST", {
              name: f.get("name"),
              body: f.get("body"),
            });
            el.reset();
            setErr("");
            board.setData(await request("/" + room.key));
          } catch (e: any) {
            setErr(e.message);
          }
        }}
      >
        <input
          name="name"
          maxLength={60}
          required
          placeholder="Your name"
          aria-label="Your name"
        />
        <textarea
          name="body"
          maxLength={800}
          required
          placeholder="Suggest a change or a place…"
          aria-label="Suggestion"
        />
        <small>
          Anyone with this link can read and post comments. Names are
          unverified.
        </small>
        {err && <p className="warning">{err}</p>}
        <button type="submit" className="secondary">
          Post suggestion
        </button>
      </form>
      {board.data?.comments.map((x: any) => (
        <div className="story" key={x.id}>
          <b>{x.name}</b>
          <p>{x.body}</p>
          <small>{new Date(x.at).toLocaleString()}</small>
          {onAccept && (
            <button className="text" onClick={() => onAccept(x)}>
              Save to trip notes
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
export function Guest({ token }: any) {
  let board = useBoard(token);
  let plan = board.data?.plan;
  return (
    <main className="guest stack">
      <b className="text">Wayfare · Shared itinerary</b>
      {board.error ? (
        <p className="warning">{board.error}</p>
      ) : plan ? (
        <>
          <h1>{plan.title}</h1>
          {plan.days.map((day: any, i: number) => (
            <div className="stack" key={i}>
              <h3>{day.heading}</h3>
              {day.stops.map((s: any, k: number) => (
                <div className="story" key={k}>
                  <small>{s.time}</small>
                  <b>{s.name}</b>
                  <span>{s.address}</span>
                  <a
                    className="text"
                    rel="noreferrer"
                    href={
                      "https://www.google.com/maps/dir/?api=1&destination=" +
                      encodeURIComponent(s.address || s.name)
                    }
                    target="_blank"
                  >
                    Directions ↗
                  </a>
                </div>
              ))}
            </div>
          ))}
          <Thread board={board} room={{ key: token }} />
        </>
      ) : (
        <p>Opening board…</p>
      )}
    </main>
  );
}
export function Live({ c, i }: any) {
  const t: Trip = c.t,
    store = "wayfare-room-" + t.id;
  const [room, change] = useState<any>(() =>
      JSON.parse(localStorage.getItem(store) || "null"),
    ),
    [enabled, enable] = useState(false),
    [msg, say] = useState("");
  useEffect(() => {
    if (location.protocol !== "file:")
      fetch("/api/ready")
        .then((r) => r.json())
        .then((d) => enable(d.app === "Wayfare"))
        .catch(() => {});
  }, []);
  const board = useBoard(room?.key);
  if (!enabled) return null;
  const save = (v: any) => {
    change(v);
    localStorage.setItem(store, JSON.stringify(v));
  };
  const plan = () => ({
    title: t.name,
    days: t.days
      .map((d, k) => ({
        heading: "Day " + (k + 1) + " · " + dateText(dateOf(t, k)),
        stops: [
          ...scheduleCards(t, k).map((b) => projected(b, dateOf(t, k))),
          ...schedule(t, d).map((r) => ({
            name: r.p.name,
            time: r.time + " – " + r.finish + " · " + r.zone,
            address: r.p.address,
          })),
        ],
      }))
      .filter((_, k) => i === -1 || i === k),
  });
  const action = (fn: any) => async () => {
    try {
      await fn();
    } catch (e: any) {
      say(e.message);
    }
  };
  let link = location.origin + "/#board=" + room?.key;
  return (
    <details className="options">
      <summary>Local guest board</summary>
      <div className="stack">
        <p>
          Open a read-only copy in another browser or profile on this Mac.
          Anyone with the local link can leave suggestions. It expires in 24
          hours or when the server stops.
        </p>
        {!room ? (
          <button
            className="primary"
            onClick={action(async () => {
              save(await request("", "POST", plan()));
              say("Board created");
            })}
          >
            <Users />
            Create board from snapshot
          </button>
        ) : (
          <>
            {!board.error && (
              <>
                <a href={link} target="_blank" rel="noopener" className="text">
                  Open guest view ↗
                </a>
                <button
                  className="secondary"
                  onClick={action(async () => {
                    await navigator.clipboard.writeText(link);
                    say("Local link copied");
                  })}
                >
                  <Copy />
                  Copy local link
                </button>
                <button
                  className="secondary"
                  onClick={action(async () => {
                    await request("/" + room.key, "PUT", plan(), room.owner);
                    say("Board updated with selected snapshot");
                  })}
                >
                  Update board with current selection
                </button>
              </>
            )}
            <button
              className="danger"
              onClick={action(async () => {
                try {
                  await request(
                    "/" + room.key,
                    "DELETE",
                    undefined,
                    room.owner,
                  );
                } catch (e: any) {
                  if (!e.message.includes("expired")) throw e;
                }
                save(null);
                say("Board closed");
              })}
            >
              Revoke link
            </button>
            {board.error ? (
              <p>{board.error}</p>
            ) : (
              <Thread
                board={board}
                room={room}
                onAccept={(x: any) =>
                  c.edit(
                    (a: Trip) =>
                      (a.notes += [
                        a.notes ? "\n" : "",
                        x.name,
                        " · ",
                        x.body,
                      ].join("")),
                  )
                }
              />
            )}
          </>
        )}
        {msg && <p role="status">{msg}</p>}
      </div>
    </details>
  );
}
