import { unzlibSync, strFromU8 } from "fflate";
import world from "./globe.txt?raw";
import streets from "./streets.txt?raw";
import type { Venue } from "./domain";
import type L from "leaflet";
function unpack(v: string) {
  return JSON.parse(
    strFromU8(unzlibSync(Uint8Array.from(atob(v), (x) => x.charCodeAt(0)))),
  );
}
const [land, detail, roads, rivers, lakes, cities] = unpack(world);
let cached: any;
function streetAtlas() {
  return (cached ??= unpack(streets));
}
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const regions = streetAtlas()[0].map(([name, x, y]) => [name, x, y]) as [
  string,
  number,
  number,
][];
export function areaFor(s: string) {
  return regions.find((r) => fold(s).includes(fold(r[0])));
}
export function offlinePlaces(term: string, limit = 25): Venue[] {
  const q = fold(term);
  if (q.length < 2) return [];
  const result: Venue[] = [];
  for (const [name, x, y] of regions)
    if (fold(name).includes(q))
      result.push({
        id: "region-" + regions.findIndex((r) => r[0] === name),
        name,
        address: "Offline atlas",
        kind: "Place",
        lat: y,
        lng: x,
      });
  for (const [i, [name, x, y, , country]] of cities.entries())
    if (fold(name).includes(q) && !result.some((v) => v.name === name))
      result.push({
        id: "city-" + i,
        name,
        address: country,
        kind: "Place",
        lat: y,
        lng: x,
        source: "Natural Earth",
      });
  const pts = streetAtlas()[2];
  for (let i = 0; i < pts.length; i++) {
    const [name, x, y, k, city, address] = pts[i];
    if (fold(name).includes(q))
      result.push({
        id: "offline-poi-" + i,
        name,
        address: [address, city].filter(Boolean).join(", "),
        kind:
          (
            {
              cafe: "Café",
              restaurant: "Restaurant",
              hotel: "Stay",
              museum: "Museum",
              park: "Park",
              viewpoint: "Viewpoint",
              station: "Train",
            } as any
          )[k] || "Place",
        lat: y,
        lng: x,

        source: "OpenStreetMap",
      });
  }
  return result
    .sort(
      (a, b) =>
        Number(fold(b.name) === q) - Number(fold(a.name) === q) ||
        Number(fold(b.name).startsWith(q)) - Number(fold(a.name).startsWith(q)),
    )
    .slice(0, limit);
}
type Path = {
  a: number[];
  left: number;
  right: number;
  top: number;
  bottom: number;
};
const prepared = new WeakMap<number[], Path>();
function path(a: number[]) {
  let p = prepared.get(a);
  if (p) return p;
  let left = 180,
    right = -180,
    bottom = 90,
    top = -90;
  for (let j = 0; j < a.length; j += 2) {
    left = Math.min(left, a[j]);
    right = Math.max(right, a[j]);
    bottom = Math.min(bottom, a[j + 1]);
    top = Math.max(top, a[j + 1]);
  }
  p = { a, left, right, bottom, top };
  prepared.set(a, p);
  return p;
}
const tiles = new Map<string, any[]>();
function getTile(
  g: any[],
  lng: number,
  lat: number,
  wide: number,
  tall: number,
  idx: number,
) {
  const id = String(idx);
  if (!tiles.has(id))
    tiles.set(
      id,
      g.map(([cls, name, a]) => [cls, name, path(a)]),
    );
  return tiles.get(id)!;
}
export function drawOffline(
  ctx: CanvasRenderingContext2D,
  t: { x: number; y: number; z: number },
) {
  const z = t.z,
    scale = 2 ** z,
    span = scale * 256;
  const inv = (y: number) =>
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) * 180) / Math.PI;
  const west = (t.x / scale) * 360 - 180,
    east = ((t.x + 1) / scale) * 360 - 180,
    north = inv(t.y),
    south = inv(t.y + 1);
  const hits = (p: Path) =>
    p.left <= east && p.right >= west && p.bottom <= north && p.top >= south;
  const inRegion = streetAtlas()[0].some(
    ([, cx, cy, w, h]) =>
      cx + w >= west && cx - w <= east && cy + h >= south && cy - h <= north,
  );
  const x = (lng: number) => ((lng + 180) / 360) * span - t.x * 256,
    y = (lat: number) =>
      ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * span -
      t.y * 256;
  function plot(p: Path) {
    let a = p.a;
    for (let i = 0; i < a.length; i += 2) {
      const u = x(a[i]),
        v = y(Math.max(-85.05, Math.min(85.05, a[i + 1])));
      if (!i) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
    }
  }
  ctx.scale(2, 2);
  ctx.fillStyle = "#b2d8eb";
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  function layer(lines: number[][], fill: string, line: string, width: number) {
    for (const a of lines) {
      const p = path(a);
      if (!hits(p)) continue;
      ctx.beginPath();
      plot(p);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (line) {
        ctx.strokeStyle = line;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
  }
  layer(inRegion && detail.length ? detail : land, "#f2f0e7", "#b5beb4", 0.8);
  if (!inRegion) return;
  layer(lakes, "#abd5ed", "", 0);
  layer(rivers, "", "#94cce5", Math.min(9, Math.max(1, 2 ** (z - 10))));
  let detailed = false;
  if (z >= 11) {
    const [regions, features] = streetAtlas();
    regions.forEach(([, cx, cy, w, h]: any, i: number) => {
      if (cx + w < west || cx - w > east || cy + h < south || cy - h > north)
        return;
      detailed = true;
      const parts: any[][] = [[], [], [], [], [], [], []];
      for (const [cls, name, p] of getTile(features[i], cx, cy, w, h, i))
        if (hits(p)) parts[cls].push(p);
      const size = Math.min(5, Math.pow(1.4, z - 13));
      function draw(id: number, color: string, width = 0) {
        ctx.beginPath();
        for (const p of parts[id]) plot(p);
        if (!width) {
          ctx.fillStyle = color;
          ctx.fill();
        } else {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.stroke();
        }
      }
      draw(0, "#c3dfb9");
      draw(1, "#a4d1e8");
      draw(2, "#a4d1e8", Math.max(1, 2.5 * size));
      if (z >= 14) draw(3, "#ffffff", size * 0.8);
      draw(4, "#e3e0d7", size * 2.4);
      draw(4, "white", size * 1.8);
      draw(5, "#d7cab5", size * 3);
      draw(5, "#ffedbe", size * 2.4);
      ctx.setLineDash([4, 3]);
      draw(6, "#a6a7b1", 1.6);
      ctx.setLineDash([]);
    });
  }
  if (!detailed)
    layer(roads, "", z < 9 ? "#d6ba91" : "#eac588", z < 9 ? 0.8 : 2);
}
export function localLabels(m: L.Map) {
  let z = m.getZoom(),
    b = m.getBounds().pad(0.1),
    a: any[] = [];
  if (z >= 10) {
    const [, shapes, poi] = streetAtlas();
    for (const [name, x, y, kind] of poi) {
      if (!b.contains([y, x])) continue;
      const key = [
        "city",
        "town",
        "village",
        "suburb",
        "station",
        "aerodrome",
        "archaeological_site",
        "museum",
        "park",
      ].indexOf(kind);
      if ((key < 0 && z < 16) || (key > 3 && z < 12)) continue;
      a.push([
        y,
        x,
        name,
        kind === "park" ? "park" : "poi",
        0,
        key < 0 ? 12 : key,
      ]);
    }
    if (z >= 14)
      for (let i = 0; i < shapes.length; i++) {
        const [, cx, cy, w, h] = streetAtlas()[0][i];
        if (
          !b.intersects([
            [cy - h, cx - w],
            [cy + h, cx + w],
          ])
        )
          continue;
        for (const [cls, name, line] of shapes[i])
          if (name && cls >= 4 && cls < 6 && b.contains([line[1], line[0]]))
            a.push([line[1], line[0], name, "road", 0, cls === 5 ? 6 : 10]);
      }
    a.sort((v, w) => v[5] - w[5]);
  }
  const towns = [...regions.map(([n, x, y]) => [n, x, y, 200000]), ...cities]
    .filter(
      ([, x, y, p]: any) =>
        b.contains([y, x]) && p >= Math.max(0, 7000000 / 2 ** (z - 2) - 5000),
    )
    .map(([name, x, y]: any) => [y, x, name, "", 0]);
  return [...towns, ...a];
}
