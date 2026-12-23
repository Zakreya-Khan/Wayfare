import { HomeSetup, useHomeSync } from "./HomeApp";
import { DropSetup, installCache } from "./AirDrop";
import { isHome, isDrop } from "./local";
import {
  databaseKey,
  isMacApp,
  isApple,
  isPhone,
  isPersonal,
  seed,
  decodeBlob,
  host,
} from "./local";
import { usePersonalDevices } from "./Devices";
import { WalletButton } from "./Wallet";
import { restore as restoreArchive } from "./io";
import { Daily } from "./TravelUI";
import { scheduleCards } from "./travel";
import "./travel.css";
import { native } from "./device";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { get, set, update, delMany } from "./local";
import { DateTime as DT } from "luxon";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  MapPinned,
  MapPin,
  Map as MapIcon,
  CalendarDays,
  Clock,
  Compass,
  Search,
  CalendarCheck,
  Menu,
  Bookmark,
  NotebookPen,
  FolderOpen,
  Settings,
  Wallet,
  Tickets,
  CheckSquare,
  ArrowUpRight,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Camera,
  Users,
  Plus,
  Footprints,
  Route,
  Car,
  Bus,
  Bike,
  Share2,
  Lock,
  GripVertical,
  Sun,
  Undo2,
  Redo2,
  SlidersHorizontal,
  ArrowLeft,
  Check,
  Trash2,
  CloudCheck,
  CalendarClock,
  Download,
  History,
  EllipsisVertical,
  X,
  List,
  Plane,
  AlertCircle,
  Pencil,
  Navigation,
  LocateFixed,
  Sparkles,
  ArrowRight,
  TriangleAlert,
} from "lucide-react";
import { Guest } from "./live";
import { Atlas } from "./Atlas";
import {
  uid,
  blankDay,
  dateOf,
  dateText,
  schedule,
  roads,
  span,
  visit,
  venue,
  type Trip,
  type Stop,
  type Venue,
} from "./domain";
import { sample, img, paris } from "./seed";
import { addVenue, fetchLeg } from "./io";
import { Dialog, Panels } from "./panels";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./style.css";
import "./more.css";
const sections: any[] = [
  ["Itinerary", CalendarDays],
  ["Explore", Compass],
  ["Saved", Bookmark],
  ["Bookings", Plane],
  ["Budget", Wallet],
  ["Lists", CheckSquare],
  ["Journal", NotebookPen],
  ["Today", Sun],
];
const icons: any = { Walk: Footprints, Drive: Car, Transit: Bus, Bike };
export function Photo({ p }: any) {
  return img(p?.pic) ? (
    <img className="photo" alt="" src={img(p.pic)} />
  ) : (
    <div className="photo placeholder">
      <MapPin />
    </div>
  );
}
export function Faces({ t }: any) {
  return (
    <span className="faces">
      {t.members.slice(0, 3).map((p: any, i: number) => (
        <span
          key={p.id}
          style={{ backgroundColor: ["#f4e4ce", "#cde3f9", "#f6d5d0"][i % 3] }}
        >
          {p.pic ? <img alt={p.name} src={img(p.pic)} /> : p.name.slice(0, 1)}
        </span>
      ))}
      {t.members.length > 3 && <span>+{t.members.length - 3}</span>}
    </span>
  );
}
function StopCard({ r, i, c }: any) {
  const { s, p, l } = r,
    { show, focus, setFocus, edit, d } = c,
    Move = icons[l?.mode] || Footprints;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: s.id });
  return (
    <div
      className="segment"
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 7 : undefined,
      }}
    >
      {l && (
        <button className="leg" onClick={() => show("leg", { index: i })}>
          <Move size={15} />
          {l.min == null ? "Set duration" : (l.est ? "~" : "") + span(l.min)}
          {Number.isFinite(l.km) && (
            <>
              {" "}
              <i /> {l.km.toFixed(1)} km
            </>
          )}{" "}
          <ChevronDown size={14} />
        </button>
      )}
      <div
        className="stoprow"
        onMouseEnter={() => setFocus({ ...p, id: s.id })}
        onMouseLeave={() => setFocus(null)}
      >
        <button
          className={"seq" + (s.visited ? " done" : "")}
          style={{
            backgroundColor: s.visited
              ? undefined
              : d.color ||
                ["#ec5036", "#6557cc", "#008875", "#b06a08", "#2681bf"][
                  c.day % 5
                ],
          }}
          title="Show on map"
          onClick={() => {
            setFocus({ ...p, id: s.id });
            c.goMap();
          }}
        >
          {s.visited ? <Check size={15} /> : i + 1}
        </button>
        <div
          className={
            "stopcard " +
            (isDragging ? "dragging " : "") +
            (focus?.id === s.id ? "hot " : "") +
            (r.error ? "issue" : "")
          }
        >
          <button
            className="stopmain"
            onClick={() => show("visit", { index: i })}
          >
            <Photo p={p} />
            <div className="stoptext">
              <div className="time">
                {r.time} – {r.finish}
                {s.locked && <Lock size={12} aria-label="Fixed time" />}
              </div>
              <strong>{p.name}</strong>
              <div className="sub">
                {r.error ? (
                  <span className="problem">
                    <AlertCircle size={13} />
                    {r.error}
                  </span>
                ) : (
                  <>
                    {p.kind}
                    <i />
                    {span(s.mins)}
                    {s.files?.length ? " · Ticket" : ""}
                  </>
                )}
              </div>
            </div>
          </button>
          <div className="stopactions">
            <button
              className="icon"
              title="Stop options"
              onClick={() => show("stopmenu", { index: i })}
            >
              <MoreHorizontal />
            </button>
            <button
              className="handle icon"
              {...attributes}
              {...listeners}
              aria-label="Reorder stop"
            >
              <GripVertical size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
function Itinerary({ c }: any) {
  const { t, day, d, show, rows, edit, goDay, compact } = c;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  let km = rows.reduce((a: number, r: any) => a + (r.l?.km || 0), 0),
    travel = rows.reduce((a: number, r: any) => a + (r.l?.min || 0), 0),
    conflicts = rows.filter((r: any) => r.error);
  return (
    <>
      <div
        className="hero"
        style={{
          backgroundImage:
            'linear-gradient(90deg,rgba(13,20,38,.48),rgba(12,22,38,.04) 85%),linear-gradient(0deg,rgba(5,12,31,.36),transparent 85%),url("' +
            img(t.cover) +
            '")',
        }}
      >
        <button
          className="coverbtn"
          title="Edit trip"
          onClick={() => show("trip", { existing: true })}
        >
          <Pencil size={16} />
        </button>
        <div className="heroText">
          <h1>{t.name}</h1>
          <button onClick={() => show("trip", { existing: true })}>
            <CalendarDays size={16} />
            {t.date
              ? dateText(
                  t.date,
                  t.days.length > 1 &&
                    t.date.slice(0, 4) ===
                      dateOf(t, t.days.length - 1).slice(0, 4)
                    ? "MMM d"
                    : "MMM d, yyyy",
                ) +
                (t.days.length > 1
                  ? " – " + dateText(dateOf(t, t.days.length - 1))
                  : "")
              : "Flexible dates"}
            <i />
            {t.days.length} day{t.days.length !== 1 ? "s" : ""}
          </button>
        </div>
      </div>
      <div className="daybar">
        <div className="days">
          {t.days.map((x: any, i: number) => (
            <button
              className={day === i ? "active" : ""}
              key={x.id}
              onClick={() => goDay(i)}
            >
              <b>Day {i + 1}</b>
              <small>
                {t.date
                  ? dateText(dateOf(t, i), "EEE, MMM d")
                  : x.title || "Flexible"}
              </small>
            </button>
          ))}
        </div>
        <button
          className="icon"
          onClick={() => show("days")}
          title="Manage days"
        >
          <List />
        </button>
      </div>
      <div className={"plan " + (compact ? "compact" : "")}>
        <div className="row">
          <h2>{d.title || dateText(dateOf(t, day), "EEEE, MMM d")}</h2>
          <div className="actions">
            <button
              className="icon shortcut"
              title="Add stop"
              onClick={() => show("add")}
            >
              <Plus />
            </button>
            <button onClick={() => show("optimize")} className="opt">
              <Route size={16} />
              Optimize
            </button>
            <button
              className="icon"
              title="Day options"
              onClick={() => show("day")}
            >
              <MoreHorizontal />
            </button>
          </div>
        </div>
        {rows.length > 0 || !scheduleCards(t, day).length ? (
          <div className="summary">
            <MapPin />
            {rows.length} stop{rows.length !== 1 ? "s" : ""}
            <i />
            <Route />
            {km.toFixed(1)} km
            <i />
            <Clock />
            {rows.some((r: any) => r.l && r.l.min == null)
              ? "Travel incomplete"
              : span(travel) + " travel"}
            {rows.some((r: any) => r.l?.est) && " (est.)"}
          </div>
        ) : (
          <div className="summary">
            <CalendarCheck /> {scheduleCards(t, day).length} booking
            {scheduleCards(t, day).length === 1 ? "" : "s"} <i /> Local times
          </div>
        )}
        <Daily c={c} />
        {d.note && (
          <button className="noteline" onClick={() => show("day")}>
            {d.note}
          </button>
        )}
        {conflicts.length > 0 && (
          <button className="warning" onClick={() => show("optimize")}>
            <TriangleAlert />
            {conflicts.length} schedule issue{conflicts.length > 1 ? "s" : ""} ·
            Review day <ArrowRight />
          </button>
        )}
        {!rows.length && !scheduleCards(t, day).length && !d.note && (
          <div className="empty">
            <MapPinned />
            <h3>Where will you go first?</h3>
            <p>Search for a place or tap a spot on the map.</p>
          </div>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (over && active.id !== over.id)
              edit((t: Trip, d: any) => {
                let ids = d.stops.map((s: Stop) => s.id);
                d.stops = arrayMove(
                  d.stops,
                  ids.indexOf(active.id),
                  ids.indexOf(over.id),
                );
              }, "Reordered stops");
          }}
        >
          <SortableContext
            items={d.stops}
            strategy={verticalListSortingStrategy}
          >
            <div className="timeline">
              {rows.map((r: any, i: number) => (
                <StopCard key={r.s.id} {...{ r, i, c }} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <button className="addline" onClick={() => show("add")}>
          <Plus size={19} />
          Add a stop
        </button>
      </div>
    </>
  );
}
type DB = {
  trips: Trip[];
  current: string;
  trash: Trip[];
  revision: string;
  history: Trip[];
  future: Trip[];
};
const store = databaseKey,
  bc = isApple
    ? { onmessage: null as any, postMessage: (_: any) => {} }
    : new BroadcastChannel("wayfare-sync:" + store);
async function boot() {
  let db: DB = await get(store);
  Object.assign(roads, (await get("saved-routes")) || {});
  if (!db && isHome) return null;
  if (!db) {
    const t = seed?.textContent
      ? await restoreArchive(
          new File(
            [decodeBlob(seed.textContent.trim(), "application/zip")],
            "Personal.zip",
          ),
          isMacApp,
        )
      : sample();
    if (!t) throw Error("Could not open the included trip.");
    db = {
      trips: [t],
      current: t.id,
      trash: [],
      revision: uid(),
      history: [],
      future: [],
    };
    await set(store, db);
  }
  let ticket = location.hash.match(/^#restore=([a-f0-9]{48})$/)?.[1];
  if (ticket && location.hostname === "127.0.0.1") {
    history.replaceState(null, "", location.pathname);
    try {
      let response = await fetch("/api/local-import", {
        method: "POST",
        headers: { "X-Wayfare-Import": ticket },
        cache: "no-store",
      });
      if (!response.ok)
        throw Error("Local import expired. Restore the ZIP from My trips.");
      const data = await response.blob();
      const key =
        "import-" +
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", await data.arrayBuffer()),
          ),
        ).join("-");
      const seen = await get(key);
      if (seen && db.trips.some((v) => v.id === seen)) return db;
      let t = await restoreArchive(new File([data], "trip.zip"));
      if (!t) throw Error("No trip found");
      if (
        !db.trips.some(
          (x) =>
            x.sourceName &&
            t!.sourceName === x.sourceName &&
            x.name === t!.name &&
            x.date === t!.date,
        )
      ) {
        await update<DB>(store, (old) => {
          if (!old) throw Error("Storage unavailable");
          return {
            ...old,
            current: t!.id,
            trips: [...old.trips, t!],
            revision: uid(),
            history: [],
            future: [],
          };
        });
        await set(key, t.id);
        db = await get(store);
        bc.postMessage("change");
      } else
        await set(
          key,
          db.trips.find(
            (x) =>
              x.sourceName === t.sourceName &&
              x.name === t.name &&
              x.date === t.date,
          )?.id,
        );
    } catch (e: any) {
      alert(e.message);
    }
  }
  return db;
}
function App({ initial }: any) {
  const [db, setDB] = useState<DB>(initial),
    [day0, setDay] = useState(
      Number(localStorage.getItem("day-" + initial.current) || 0),
    ),
    [section, setSection] = useState("Itinerary"),
    [modal, setModal] = useState<any>(null),
    [message, setMessage] = useState(""),
    [focus, setFocus] = useState<any>(null),
    [mobileMap, setMap] = useState(false),
    [expand, setExpand] = useState(false),
    [compact, setCompact] = useState(false),
    [extra, setExtra] = useState<Venue>(),
    [status, setStatus] = useState("Saved locally"),
    [theme, setTheme] = useState(
      localStorage.getItem("wayfareTheme") || "light",
    ),
    [version, tick] = useState(0);
  const dbRef = useRef<DB>(db),
    timer = useRef<any>(null),
    scroll = useRef<HTMLDivElement>(null);
  const t = db.trips.find((t) => t.id === db.current) || db.trips[0],
    day = Math.min(day0, t.days.length - 1),
    d = t.days[day],
    rows = schedule(t, d);
  const notify = (s: string) => {
    setMessage(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 3800);
  };
  const close = () => {
    setModal(null);
    setExtra(undefined);
  };
  const show = (kind: string, opt = {}) => {
    setMessage("");
    setModal({ kind, key: uid(), revision: dbRef.current.revision, ...opt });
  };
  useEffect(() => {
    if (isApple) {
      const shortcut = (e: Event) => {
        const key = (e as CustomEvent).detail;
        if (
          [
            "wallet",
            "search",
            "share",
            "offline",
            "trips",
            "inbox",
            "settings",
            "tools",
            "booking",
            "expense",
            "add",
            "pack",
            "clip",
          ].includes(key)
        )
          show(key);
        if (key === "today") {
          close();
          go("Today");
        }
      };
      window.addEventListener("wayfare-menu", shortcut);
      const capture = (e: Event) => {
        const data = (e as CustomEvent).detail;
        if (
          document.querySelector("dialog[open]") &&
          !confirm(
            "Close the current form and review the link from Chrome? Unsaved changes in this form will be lost.",
          )
        )
          return;
        show("clip", { title: data.title, url: data.url, memo: data.memo });
      };
      window.addEventListener("wayfare-clip", capture);
      void host("ready");
      return () => {
        window.removeEventListener("wayfare-menu", shortcut);
        window.removeEventListener("wayfare-clip", capture);
      };
    }
    let start = location.hash.slice(1);
    if (["today", "offline", "wallet"].includes(start)) {
      history.replaceState(null, "", location.pathname);
      if (start === "today") go("Today");
      else show(start);
      return;
    }
    if (!location.hash.startsWith("#clip=")) return;
    const clip = new URLSearchParams(location.hash.slice(6));
    history.replaceState(null, "", location.pathname);
    show("clip", {
      title: (clip.get("title") || "").slice(0, 200),
      url: (clip.get("url") || "").slice(0, 1200),
      memo: (clip.get("memo") || "").slice(0, 1800),
    });
  }, []);
  const goDay = (i: number) => {
    setDay(i);
    setSection("Itinerary");
    setFocus(null);
    scroll.current?.scrollTo(0, 0);
  };
  const go = (name: string) => {
    setSection(name);
    setMap(false);
    setExpand(false);
    setExtra(undefined);
    scroll.current?.scrollTo(0, 0);
  };
  const goMap = () => {
    if (matchMedia("(max-width: 800px)").matches) setMap(true);
  };
  const receive = (next: DB) => {
    dbRef.current = next;
    setDB(next);
  };
  useEffect(() => {
    bc.onmessage = async () => {
      let latest = await get(store);
      if (latest.revision !== dbRef.current.revision) {
        receive(latest);
        notify("Updated from another window");
      }
    };
    return () => {
      bc.onmessage = null;
    };
  }, []);
  const commit = (next: DB, msg?: string) => {
    if (db.revision !== dbRef.current.revision)
      return notify("Trip changed. Try again.");
    let rev = dbRef.current.revision;
    next.revision = uid();
    receive(next);
    setStatus("Saving…");
    const stillUsed = new Set(
      [...next.trips, ...next.trash, ...next.history, ...next.future].flatMap(
        (t) => t.files.map((f) => f.id),
      ),
    );
    const unlinked = [
      ...db.trips,
      ...db.trash,
      ...db.history,
      ...db.future,
    ].flatMap((t) =>
      t.files.filter((f) => !stillUsed.has(f.id)).map((f) => "file:" + f.id),
    );
    update<DB>(store, (old) => {
      if (old?.revision !== rev)
        throw Error("Another window saved first. Check the latest plan.");
      return next;
    })
      .then(() => {
        bc.postMessage("change");
        if (unlinked.length) delMany([...new Set(unlinked)]).catch(() => {});
        setStatus("Saved locally");
      })
      .catch(async (e) => {
        setStatus("Save failed");
        receive(await get(store));
        notify(e.message);
      });
    close();
    if (msg) notify(msg);
  };
  const edit = (
    fn: (t: Trip, d: (typeof t.days)[0]) => void,
    msg = "Changes saved",
  ) => {
    if (modal && modal.revision !== dbRef.current.revision) {
      close();
      return notify("Plan changed in another window. Reopen to review.");
    }
    if (db.revision !== dbRef.current.revision)
      return notify("Plan changed. Try again.");
    let next = structuredClone(t);
    fn(next, next.days[day]);
    commit(
      {
        ...db,
        trips: db.trips.map((x) => (x.id === t.id ? next : x)),
        history: [...db.history, t].slice(-25),
        future: [],
      },
      msg,
    );
  };
  const purge = (trip: Trip) => {
    const trash = db.trash.filter((x) => x.id !== trip.id);
    commit({ ...db, trash }, "Trip deleted permanently");
  };
  const undo = (redo = false) => {
    let a = redo ? "future" : "history",
      b = redo ? "history" : "future",
      prev = db[a].at(-1);
    if (!prev) return notify("No more changes");
    commit(
      {
        ...db,
        [a]: db[a].slice(0, -1),
        [b]: [...db[b], t],
        trips: db.trips.map((x) => (x.id === t.id ? prev : x)),
      },
      redo ? "Redone" : "Undone",
    );
  };
  const switchTrip = (x: Trip, list = db.trips, trash = db.trash) => {
    commit({
      ...db,
      trips: list.some((r) => r.id === x.id) ? list : [...list, x],
      current: x.id,
      trash,
      history: [],
      future: [],
    });
    setDay(0);
    go("Itinerary");
    setFocus(null);
  };
  const add = (v: Venue) => {
    if (expand) setExpand(false);
    setMap(false);
    show("visit", { p: v, add: true });
  };
  const open = (s: Stop, i: number) => {
    goDay(i);
    show("visit", { index: t.days[i].stops.findIndex((v) => v.id === s.id) });
  };
  useEffect(() => {
    localStorage.setItem("day-" + t.id, String(day));
    document
      .querySelector(".days .active")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [day, t.id, section]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("wayfareTheme", theme);
  }, [theme]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (modal) close();
        else {
          setMap(false);
          setExpand(false);
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show("search");
      }
      if (
        !modal &&
        (e.metaKey || e.ctrlKey) &&
        e.key === "z" &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        undo(e.shiftKey);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useHomeSync(db, modal, status, async () => {
    const incoming = await get(store);
    if (incoming && incoming.revision !== dbRef.current.revision) {
      receive(incoming);
      setFocus(null);
      notify(isMacApp ? "Updated from iPhone" : "Updated from Mac");
    }
  });
  usePersonalDevices(
    db,
    modal,
    status,
    async () => {
      const incoming = await get(store);
      if (incoming && incoming.revision !== dbRef.current.revision) {
        receive(incoming);
        setFocus(null);
        notify("Updated from your paired device");
      }
    },
    (next: any) => {
      if (next.revision === dbRef.current.revision)
        commit(next, "Flight report updated");
    },
  );
  const c: any = {
    onTransfer: (next: DB) => {
      receive(next);
      bc.postMessage("change");
      setDay(0);
      setFocus(null);
      go("Itinerary");
      close();
      notify("Saved on this device");
    },
    db,
    t,
    d,
    day,
    rows,
    message,
    section,
    purge,
    edit,
    commit,
    undo,
    show,
    close,
    modal,
    notify,
    goDay,
    go,
    add,
    focus,
    setFocus,
    goMap,
    extra,
    setExtra,
    compact,
    setCompact,
    theme,
    setTheme,
    switchTrip,
    refresh: () => tick((v) => v + 1),
  };
  return (
    <div
      className={
        "app" + (mobileMap ? " mobilemap" : "") + (expand ? " expanded" : "")
      }
    >
      <header>
        <button className="brand" onClick={() => show("trips")}>
          <svg viewBox="0 0 40 40">
            <rect width="40" height="40" rx="13" fill="currentColor" />
            <path
              d="M7 12l6.6 17 6.4-11 6.1 11L33 10"
              stroke="white"
              fill="none"
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx="20" cy="9.5" r="2.7" fill="#fff" />
          </svg>
          Wayfare
        </button>
        <span className="vline" />
        <button onClick={() => show("trips")} className="picktrip">
          <FolderOpen />
          {"My trips"}
          <ChevronDown size={15} />
        </button>
        <div className="grow" />
        <button
          className="search"
          aria-label="Search trip"
          onClick={() => show("search")}
        >
          <Search />
          Search trip<kbd>⌘ K</kbd>
        </button>
        <button
          className="savestat"
          onClick={() => show("offline")}
          title="Offline access and backups"
        >
          <CloudCheck />
          {status}
        </button>
        <div className="history">
          <button
            className="icon"
            disabled={!db.history.length}
            onClick={() => undo()}
            title="Undo"
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            disabled={!db.future.length}
            onClick={() => undo(true)}
            title="Redo"
          >
            <Redo2 />
          </button>
        </div>
        <button
          title="Tripmates"
          className="people"
          onClick={() => show("people")}
        >
          <Faces t={t} />
        </button>
        <WalletButton c={c} />
        <button
          aria-label="Share"
          className="primary sharebtn"
          onClick={() => show("share")}
        >
          <Share2 size={17} />
          Share
        </button>
        <button className="icon" title="More" onClick={() => show("more")}>
          <MoreHorizontal />
        </button>
      </header>
      <div className="workspace">
        <nav>
          {sections.map(([name, Icon], idx) => (
            <button
              key={name}
              className={
                (section === name && !mobileMap ? "active " : "") +
                (idx > 2 ? "optional" : "")
              }
              onClick={() => go(name)}
            >
              <Icon />
              {name}
            </button>
          ))}
          <button className="optional" onClick={() => show("wallet")}>
            <Tickets />
            Wallet
          </button>
          <button className="optional" onClick={() => show("tools")}>
            <SlidersHorizontal />
            Tools
          </button>
          <div className="grow" />
          <button className="optional" onClick={() => show("settings")}>
            <Settings />
            Settings
          </button>
          <button
            className={"mobile " + (mobileMap ? "active" : "")}
            onClick={() => setMap(!mobileMap)}
          >
            <MapIcon />
            Map
          </button>
          <button className="mobile" onClick={() => show("more")}>
            <Menu />
            More
          </button>
        </nav>
        <div ref={scroll} className="left" key={section}>
          {section === "Itinerary" ? <Itinerary c={c} /> : <Panels c={c} />}
        </div>
        <Atlas
          {...{ t, day, focus, add, open, expand, extra, version }}
          onBooking={(x: any) => show("reservation", { x })}
          onDay={goDay}
          visible={mobileMap || expand}
          toggle={() => setExpand(!expand)}
        />
      </div>
      {modal && <Dialog key={modal.key} c={c} />}
      {message && !modal && (
        <div role="status" className="toast" onClick={() => setMessage("")}>
          {message}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
let token = location.hash.match(/^#board=([a-f0-9]{48})$/)?.[1];
if (isDrop) void installCache();
if (token && !isHome) root.render(<Guest token={token} />);
else
  boot()
    .then((initial) =>
      root.render(
        initial ? (
          <App initial={initial} />
        ) : isDrop ? (
          <DropSetup open={(db) => root.render(<App initial={db} />)} />
        ) : (
          <HomeSetup open={(db) => root.render(<App initial={db} />)} />
        ),
      ),
    )
    .catch(() =>
      root.render(
        <p>
          {isPhone
            ? "Could not open your iPhone library. Unlock your phone, check storage and reopen Wayfare."
            : isMacApp
              ? "Could not open the local Wayfare library. Check available disk space and reopen the app. Your files are under Application Support → Wayfare Personal."
              : "Wayfare needs browser storage. Open in Chrome or Safari with site storage enabled."}
        </p>,
      ),
    );
if (
  !native &&
  !isHome &&
  (location.protocol === "http:" || location.protocol === "https:")
) {
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "./manifest.webmanifest";
  document.head.append(manifest);
  navigator.serviceWorker?.register("./sw.js").catch(() => {});
}
