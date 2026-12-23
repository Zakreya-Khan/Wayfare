import { drawOffline, localLabels, regions, areaFor } from "./offlineMap";
import { esc } from "./io";
import { scheduleCards, pointsFor } from "./travel";
import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import {
  Layers,
  Maximize2,
  Minimize2,
  LocateFixed,
  Plus,
  Minus,
  ChevronDown,
  MapPin,
  X,
  Check,
  MapPinned,
} from "lucide-react";
import { venue, leg, type Venue, type Trip, type Stop } from "./domain";
const local = import.meta.glob("./data/*.pbf", {
  eager: true,
  query: "?url&inline",
  import: "default",
}) as Record<string, string>;
const cache = new Map<string, VectorTile>();
const coords = (v: Venue) => [v.lat!, v.lng!] as [number, number];
const accent = "#f05539";
function tileLayer() {
  const grid = new L.GridLayer({ maxZoom: 19, minZoom: 1, keepBuffer: 1 });
  (grid as any).createTile = (c, done) => {
    let z = c.z,
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d")!;
    canvas.width = canvas.height = 512;
    let factor = 2 ** (z - Math.min(13, z)),
      x = Math.floor(c.x / factor),
      y = Math.floor(c.y / factor),
      key = "./data/" + x + "-" + y + ".pbf",
      url = local[key];
    if (!url || z < 12 || z > 15) {
      requestAnimationFrame(() => {
        try {
          drawOffline(ctx, c);
          done(undefined, canvas);
        } catch (e) {
          done(e as Error, canvas);
        }
      });
      return canvas;
    }
    requestAnimationFrame(() => {
      try {
        ctx.scale(2, 2);
        ctx.fillStyle = "#f1efea";
        ctx.fillRect(0, 0, 256, 256);
        for (let tx = x; tx <= Math.floor((c.x + 0.999) / factor); tx++)
          for (let ty = y; ty <= Math.floor((c.y + 0.999) / factor); ty++) {
            let f = "./data/" + tx + "-" + ty + ".pbf";
            if (!local[f]) continue;
            if (!cache.has(f))
              cache.set(
                f,
                new VectorTile(
                  new Pbf(
                    Uint8Array.from(atob(local[f].split(",")[1]), (a) =>
                      a.charCodeAt(0),
                    ),
                  ) as any,
                ),
              );
            let layers = cache.get(f)!.layers,
              sz = 256 * factor,
              r = sz / 4096;
            ctx.save();
            ctx.translate(tx * sz - c.x * 256, ty * sz - c.y * 256);
            ctx.beginPath();
            ctx.rect(0, 0, sz, sz);
            ctx.clip();
            function draw(
              layer: string,
              paint: (p: any) => [string, number?] | null,
            ) {
              let l = layers[layer];
              if (!l) return;
              for (let i = 0; i < l.length; i++) {
                let a = l.feature(i),
                  style = paint(a.properties);
                if (!style) continue;
                const box = a.bbox();
                if (
                  box[2] * r + tx * sz < c.x * 256 - 4 ||
                  box[0] * r + tx * sz > c.x * 256 + 260 ||
                  box[3] * r + ty * sz < c.y * 256 - 4 ||
                  box[1] * r + ty * sz > c.y * 256 + 260
                )
                  continue;
                ctx.beginPath();
                for (let line of a.loadGeometry()) {
                  for (let j = 0; j < line.length; j++) {
                    let p = line[j];
                    if (!j) ctx.moveTo(p.x * r, p.y * r);
                    else ctx.lineTo(p.x * r, p.y * r);
                  }
                }
                if (style[1]) {
                  ctx.strokeStyle = style[0];
                  ctx.lineWidth = style[1];
                  ctx.stroke();
                } else {
                  ctx.fillStyle = style[0];
                  ctx.fill("evenodd");
                }
              }
            }
            draw("landuse", (p) =>
              ["cemetery", "pitch", "zoo"].includes(p.class)
                ? ["#cce5c6"]
                : ["school", "hospital", "university"].includes(p.class)
                  ? ["#ebe5e1"]
                  : null,
            );
            draw("landcover", () => ["#bce1ba"]);
            draw("park", () => ["#c4e5bc"]);
            draw("water", () => ["#9ecfec"]);
            draw("waterway", () => ["#9ecfec", 2]);
            if (z >= 15) draw("building", () => ["#e2ded8"]);
            let scale = Math.pow(factor, 0.57);
            draw("transportation", (p) =>
              p.class === "minor"
                ? ["#fff", 1.45 * scale]
                : p.class === "rail"
                  ? ["#d9d7d2", 0.65 * scale]
                  : ["path", "service"].includes(p.class)
                    ? ["#ffffffaa", 0.7 * scale]
                    : null,
            );
            for (let outline of [true, false])
              draw("transportation", (p) => {
                let w: any = {
                  trunk: 4,
                  motorway: 4,
                  primary: 3.8,
                  secondary: 3.2,
                  tertiary: 2.4,
                };
                return w[p.class]
                  ? [
                      outline ? "#dddcd5" : "#fffefa",
                      w[p.class] * scale + (outline ? 0.95 : 0),
                    ]
                  : null;
              });
            ctx.restore();
          }
        done(undefined, canvas);
      } catch (e) {
        done(e as Error, canvas);
      }
    });
    return canvas;
  };
  return grid;
}
const labels: any[][] = [
  [48.877, 2.317, "PARC MONCEAU"],
  [48.871, 2.304, "CHAMPS-ÉLYSÉES"],
  [48.865, 2.291, "CHAILLOT"],
  [48.84, 2.303, "15ᵉ ARR."],
  [48.8492, 2.332, "Jardin du Luxembourg", "park"],
  [48.8573, 2.316, "7ᵉ ARR."],
  [48.8685, 2.334, "1ᵉʳ ARR."],
  [48.879, 2.344, "9ᵉ ARR."],
  [48.8507, 2.3475, "LATIN QUARTER"],
  [48.8545, 2.282, "PASSY"],
  [48.869, 2.354, "2ᵉ ARR."],
  [48.84, 2.35, "5ᵉ ARR."],
  [48.8724, 2.318, "8ᵉ ARR."],
  [48.858, 2.3595, "LE MARAIS"],
  [48.853, 2.332, "SAINT-GERMAIN"],
  [48.8823, 2.308, "17ᵉ ARR."],
  [48.866, 2.368, "3ᵉ ARR."],
  [48.858, 2.374, "BASTILLE"],
  [48.885, 2.338, "MONTMARTRE"],
  [48.8581, 2.3365, "La Seine", "river"],
  [48.8634, 2.311, "La Seine", "river"],
  [48.86, 2.275, "16ᵉ ARR."],
  [48.848, 2.32, "6ᵉ ARR."],
  [48.847, 2.293, "GRENELLE"],
  [48.864, 2.339, "Palais Royal", "poi"],
  [48.8718, 2.332, "Opéra Garnier", "poi"],
  [48.8759, 2.349, "Gare de l’Est", "poi"],
  [48.856, 2.312, "Les Invalides", "poi"],
  [48.8494, 2.301, "École Militaire", "poi"],
  [48.8637, 2.286, "Trocadéro", "poi"],
  [48.8795, 2.309, "Parc Monceau", "park"],
  [48.8457, 2.347, "Panthéon", "poi"],
  [48.8585, 2.323, "Musée Rodin", "poi"],
  [48.851, 2.303, "AVENUE DE SUFFREN", "road", 31],
  [48.8667, 2.316, "AVENUE DES CHAMPS-ÉLYSÉES", "road", 23],
  [48.861, 2.3516, "RUE DE RIVOLI", "road", -21],
  [48.847, 2.325, "RUE DE RENNES", "road", -55],
  [48.8789, 2.294, "TERNES"],
  [48.8434, 2.328, "MONTPARNASSE"],
];
export function Atlas({
  t,
  day,
  onDay,
  onBooking,
  focus,
  open,
  add,
  preview,
  expand,
  toggle,
  visible,
  extra,
  version,
}: any) {
  let ref = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    [pop, setPop] = useState(""),
    [all, setAll] = useState(false),
    [saved, setSaved] = useState(false),
    [lines, setLines] = useState(true),
    [classic, setClassic] = useState(false),
    [pin, setPin] = useState<any>(null),
    [error, setError] = useState("");
  const [narrow, narrower] = useState(false);
  const fit = useRef<() => void>(() => {}),
    d = t.days[day],
    sig =
      t.id +
      "-" +
      day +
      "-" +
      all +
      "-" +
      saved +
      "-" +
      extra?.id +
      "-" +
      JSON.stringify(
        t.days.map((d: any) =>
          d.stops.map((s: any) => [
            s.id,
            s.mode,
            s.place,
            s.manual,
            venue(t, s)?.lat,
            venue(t, s)?.lng,
          ]),
        ),
      ) +
      JSON.stringify(t.lists);
  useEffect(() => {
    if (!ref.current) return;
    const m = L.map(ref.current, {
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      minZoom: 2,
      maxZoom: 18,
      worldCopyJump: true,
    }).setView([48.859, 2.324], 13);
    map.current = m;
    m.on("click", (e: any) => {
      setPop("");
      setPin(e.latlng);
    });
    let observer = new ResizeObserver(() => {
      m.invalidateSize({ animate: false });
      narrower(m.getSize().x < 550);
      fit.current();
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!;
    let g = classic
      ? L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png")
      : tileLayer();
    g.addTo(m);
    let bad = false;
    g.on("tileerror", () => {
      if (!bad) {
        setError("Some map tiles are unavailable");
        bad = true;
      }
    });
    g.on("tileload", () => {
      if (!bad) setError("");
    });
    return () => {
      m.removeLayer(g);
    };
  }, [classic]);
  useEffect(() => {
    const m = map.current!;
    let g = L.layerGroup().addTo(m);
    let redraw = () => {
      g.clearLayers();
      if (classic) return;
      const entries = [
        ...(m.getZoom() >= 12 && m.getZoom() <= 15 ? labels : []),
        ...localLabels(m),
      ];
      const used: any[] = [];
      for (let [lat, lng, text, kind, angle] of entries) {
        if (
          (kind === "road" && m.getZoom() < 13.5) ||
          (m.getSize().x < 530 && kind === "poi")
        )
          continue;
        if (!m.getBounds().pad(0.12).contains([lat, lng])) continue;
        let p = m.latLngToLayerPoint([lat, lng]);
        if (
          used.some((q) => Math.abs(p.x - q.x) < 91 && Math.abs(p.y - q.y) < 32)
        )
          continue;
        used.push(p);
        L.marker([lat, lng], {
          interactive: false,
          keyboard: false,
          zIndexOffset: -2000,
          icon: L.divIcon({
            className: "geo " + (kind || ""),
            html:
              '<span style="transform:rotate(' +
              (angle || 0) +
              'deg)">' +
              esc(text) +
              "</span>",
            iconSize: [140, 20],
          }),
        }).addTo(g);
      }
    };
    m.on("moveend", redraw);
    redraw();
    return () => {
      m.off("moveend", redraw);
      g.remove();
    };
  }, [classic]);
  useEffect(() => {
    const m = map.current!,
      g = L.layerGroup().addTo(m),
      points: L.LatLngTuple[] = [];
    const dot = (
      p: Venue,
      n: string,
      color: string,
      fn: () => void,
      selected = false,
    ) => {
      if (p?.lat == null || p?.lng == null) return;
      let pt = coords(p);
      points.push(pt);
      if (!/^#[0-9a-f]{6}$/i.test(color)) color = accent;
      let mk = L.marker(pt, {
        title: p.name,
        alt: p.name,
        zIndexOffset: selected ? 1200 : 200,
        icon: L.divIcon({
          className: "marker" + (selected ? " selected" : ""),
          iconSize: [36, 44],
          iconAnchor: [18, 40],
          html: '<b style="background:' + color + '"><i>' + n + "</i></b>",
        }),
      }).addTo(g);
      mk.on("click", () => {
        setPin(null);
        fn();
      });
      let label = document.createElement("span");
      label.textContent = p.name;
      if (
        !all &&
        !saved &&
        n !== "☆" &&
        m.getContainer().clientWidth >= 550 &&
        points.length <= 10
      )
        mk.bindTooltip(label, {
          permanent: true,
          direction: "bottom",
          offset: [0, 4],
          className: "pinlabel",
        });
      else mk.bindTooltip(label);
    };
    t.days.forEach((dd: DayLike, idx: number) => {
      if (!all && idx !== day) return;
      const stops: Stop[] = idx === day && preview ? preview : dd.stops;
      let color =
        dd.color ||
        [accent, "#6557cc", "#008875", "#b06a08", "#2681bf"][idx % 5];
      stops.forEach((s, i) => {
        let p = venue(t, s);
        if (i && lines) {
          let a = venue(t, stops[i - 1]);
          if (a?.lat != null && p?.lat != null) {
            let road = leg(a, p, stops[i - 1], s).road,
              path = (road?.path || [coords(a), coords(p)]) as L.LatLngTuple[];
            const ink = all ? color : "#5a65df";
            L.polyline(path, {
              color: "white",
              opacity: 0.9,
              weight: 7,
              interactive: false,
            }).addTo(g);
            L.polyline(path, {
              color: ink,
              weight: 4.5,
              dashArray: road ? undefined : "7 8",
              opacity: 0.95,
              interactive: false,
            }).addTo(g);
          }
        }
        dot(p, String(i + 1), color, () => open(s, idx), s.id === focus?.id);
      });
    });
    let seen = new Set<string>();
    for (let b of scheduleCards(t, day, all)) {
      let pts = pointsFor(b);
      if (lines && pts.length === 2 && b.type !== "Car") {
        L.polyline(pts.map(coords), {
          color: b.type === "Flight" ? "#345bed" : "#008875",
          weight: 3,
          dashArray: "7 7",
          interactive: false,
        }).addTo(g);
      }
      for (let p of pts) {
        let k = coords(p).join("/");
        if (seen.has(k)) continue;
        seen.add(k);
        dot(
          p,
          b.type === "Flight"
            ? "✈"
            : b.type === "Train"
              ? "T"
              : b.type === "Car"
                ? "C"
                : "H",
          b.type === "Flight" ? "#345bed" : "#008875",
          () => onBooking(b),
        );
      }
    }
    if (saved)
      t.places
        .filter((p: Venue) => t.lists.some((l: any) => l.ids.includes(p.id)))
        .forEach((p: Venue) => dot(p, "☆", "#0c846d", () => add(p)));
    if (extra) dot(extra, "+", "#152c41", () => add(extra), true);
    fit.current = () => {
      if (!m.getSize().x || !m.getSize().y) return;
      let small = m.getSize().x < 550;
      const region = !all && areaFor(d.title);
      if (
        region &&
        !d.stops.length &&
        !extra &&
        !saved &&
        !scheduleCards(t, day).some((b) => ["Flight", "Train"].includes(b.type))
      )
        m.setView([region[2], region[1]], 13, { animate: false });
      else if (points.length)
        m.fitBounds(points, {
          paddingTopLeft: small ? [40, 88] : [75, 112],
          paddingBottomRight: small ? [44, 82] : [86, 115],
          maxZoom: 15,
          animate: false,
        });
      else if (t.home) m.setView(t.home, 12);
      else if (t.places.some((p: Venue) => p.lat != null))
        m.setView(coords(t.places.find((p: Venue) => p.lat != null)), 12);
      else m.setView([25, 4], 2);
    };
    fit.current();
    return () => {
      g.remove();
    };
  }, [
    sig,
    t.date,
    JSON.stringify(t.bookings),
    narrow,
    version,
    t.home?.join(),
    lines,
    JSON.stringify(preview),
    t.days.map((d: any) => d.color).join(),
    visible,
    t.places.map((p: Venue) => p.name).join(),
  ]);
  useEffect(() => {
    let m = map.current!;
    m.eachLayer((l: any) => {
      if (l instanceof L.Marker && l.options.title)
        l.getElement()?.classList.toggle(
          "selected",
          focus?.name === l.options.title,
        );
    });
    if (focus?.lat != null && !m.getBounds().pad(-0.12).contains(coords(focus)))
      m.panTo(coords(focus));
  }, [focus]);
  useEffect(() => {
    setPin(null);
  }, [day, t.id]);
  return (
    <div className="atlas">
      <div ref={ref} className="leaf" />
      <div className="map-top">
        <button
          className="float"
          onClick={() => setPop(pop === "days" ? "" : "days")}
        >
          <span
            className="bead"
            style={{
              background: all
                ? "#364257"
                : d.color ||
                  [accent, "#6557cc", "#008875", "#b06a08", "#2681bf"][day % 5],
            }}
          />
          {all ? "All days" : "Day " + (day + 1)} <ChevronDown size={16} />
        </button>
        <button
          className="float"
          title="Layers"
          onClick={() => setPop(pop === "layers" ? "" : "layers")}
        >
          <Layers size={18} />
          Layers
        </button>
        <button
          className="float expand"
          aria-label="Expand map"
          onClick={toggle}
        >
          {expand ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {pop && (
        <div className="map-menu panel">
          {pop === "days" ? (
            [
              "All days",
              ...t.days.map((_: any, i: number) => "Day " + (i + 1)),
            ].map((n, i) => (
              <button
                key={i}
                onClick={() => {
                  setAll(!i);
                  if (i) onDay(i - 1);
                  setPop("");
                }}
              >
                {n}
                {(all ? i === 0 : i === day + 1) && <Check />}
              </button>
            ))
          ) : (
            <>
              {[
                [saved, setSaved, "Saved places"],
                [lines, setLines, "Route lines"],
                [classic, setClassic, "Online street map"],
              ].map(([v, set, title]: any) => (
                <button key={title} onClick={() => set(!v)}>
                  {title}
                  {v && <Check />}
                </button>
              ))}
              <select
                aria-label="Browse offline maps"
                value=""
                onChange={(e) => {
                  const r = regions[+e.target.value];
                  if (!r) return;
                  setClassic(false);
                  setPop("");
                  map.current!.setView([r[2], r[1]], 14);
                }}
              >
                <option disabled value="">
                  Offline areas
                </option>
                {regions.map((r, i) => (
                  <option value={i} key={r[0]}>
                    {r[0]}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      )}
      <div className="map-controls">
        <button
          className="float"
          title="Fit route"
          onClick={() => fit.current()}
        >
          <LocateFixed />
        </button>
        <div className="float">
          <button aria-label="Zoom in" onClick={() => map.current!.zoomIn()}>
            <Plus />
          </button>
          <button aria-label="Zoom out" onClick={() => map.current!.zoomOut()}>
            <Minus />
          </button>
        </div>
      </div>
      {error && <div className="maperror">{error}</div>}
      {pin && (
        <div className="dropped panel">
          <MapPin />
          <button
            onClick={() => {
              add({
                id: crypto.randomUUID(),
                name: "Dropped pin",
                address: pin.lat.toFixed(5) + ", " + pin.lng.toFixed(5),
                lat: pin.lat,
                lng: pin.lng,
                kind: "Place",
              });
              setPin(null);
            }}
          >
            Add this location
          </button>
          <button title="Dismiss pin" onClick={() => setPin(null)}>
            <X />
          </button>
        </div>
      )}
      <div className="attr">
        {!classic && <>Offline · Natural Earth · </>}
        <a target="_blank" href="https://openfreemap.org">
          OpenFreeMap
        </a>{" "}
        ·{" "}
        <a target="_blank" href="https://openmaptiles.org">
          OpenMapTiles
        </a>{" "}
        ·{" "}
        <a target="_blank" href="https://www.openstreetmap.org/copyright">
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}
type DayLike = { color?: string; stops: Stop[] };
