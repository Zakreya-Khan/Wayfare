import { isMacApp, isPhone, isApple } from "./local";
import React, { useState, useEffect } from "react";
import Papa from "papaparse";
import { uid, type Trip, type Venue } from "./domain";
import { addVenue } from "./io";
import { Field, Form } from "./panels";
import { native } from "./device";
import { webURL } from "./travel";
import { get } from "./local";

function readXml(text: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error("Choose an XML file without custom document definitions.");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("Could not read map file.");
  let output: string[][] = [];
  for (let e of Array.from(doc.getElementsByTagName("*"))) {
    let kind = e.localName;
    if (!["Placemark", "rtept", "wpt", "trkpt"].includes(kind)) continue;
    let name =
      e.getElementsByTagNameNS("*", "name")[0]?.textContent?.trim() ||
      "Point " + (output.length + 1);
    if (kind === "Placemark") {
      let coords = e
        .getElementsByTagNameNS("*", "Point")[0]
        ?.getElementsByTagNameNS("*", "coordinates")[0]?.textContent;
      if (!coords) continue;
      let [lng, lat] = coords.trim().split(",");
      output.push([name, lat, lng]);
    } else
      output.push([
        name,
        e.getAttribute("lat") || "",
        e.getAttribute("lon") || "",
      ]);
  }
  if (!output.length)
    throw Error("No KML points or GPX waypoints, route or track points found.");
  return Papa.unparse(output);
}
export function MapImport({ c }: any) {
  let [raw, write] = useState(""),
    [err, say] = useState(""),
    [fields, select] = useState([0, 1, 2, -1]),
    [header, setHeader] = useState(false);
  const parsed = Papa.parse<string[]>(raw, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  const cols = parsed.data[0] || [];
  const rows = parsed.data.slice(header ? 1 : 0);
  const options = [
    [-1, "Skip"],
    ...cols.map((v, i) => [i, String(i + 1) + " · " + v.slice(0, 48)]),
  ];
  function set(s: string) {
    write(s);
    say("");
    const h =
      Papa.parse<string[]>(s, { delimiter: ",", preview: 1 }).data[0]?.map(
        (v) => v.trim().toLowerCase(),
      ) || [];
    const lookup = (k: string[]) => h.findIndex((v) => k.includes(v));
    const name = lookup(["name", "title", "place", "location"]);
    let has = name !== -1 && h.length > 1;
    setHeader(has);
    select(
      has
        ? [
            name,
            lookup(["latitude", "lat"]),
            lookup(["longitude", "lng", "lon"]),
            lookup(["address", "street"]),
          ]
        : [0, h.length >= 2 ? 1 : -1, h.length >= 3 ? 2 : -1, -1],
    );
  }
  async function read(file: File) {
    if (!file) return;
    try {
      if (file.size > 4e6) throw Error("Use a file under 4 MB.");
      const s = await file.text();
      const xml = /\.(kml|gpx)$/i.test(file.name);
      set(xml ? readXml(s) : s);
      if (xml) {
        setHeader(false);
        select([0, 1, 2, -1]);
        say(
          "Only names and point coordinates are kept. Lines, polygons, times and metadata are omitted.",
        );
      }
    } catch (e: any) {
      set("");
      say(e.message);
    }
  }
  return (
    <Form
      cta="Import to Saved"
      submit={(f: FormData) => {
        if (!rows.length || rows.length > 5000 || parsed.errors.length)
          throw Error(
            "Check CSV quoting and provide between 1 and 5,000 rows.",
          );
        const incoming = rows.map((row, i) => {
          let [name, lat, lng, address] = fields.map(
            (k) => row[k]?.trim() || "",
          );
          if (
            !name ||
            !!lat !== !!lng ||
            (lat && !(Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180))
          )
            throw Error(
              "Check name and coordinates on row " + (i + (header ? 2 : 1)),
            );
          return {
            id: uid(),
            name,
            lat: lat ? +lat : undefined,
            lng: lng ? +lng : undefined,
            address,
            kind: "Place",
          } as Venue;
        });
        c.edit((t: Trip) => {
          const list = t.lists[Number(f.get("list"))];
          for (const v of incoming) {
            let p =
              t.places.find(
                (x) =>
                  x.name.trim().toLowerCase() === v.name.toLowerCase() &&
                  x.lat === v.lat &&
                  x.lng === v.lng &&
                  x.address === v.address,
              ) || addVenue(t, v);
            if (!list.ids.includes(p.id)) list.ids.push(p.id);
          }
        }, "Places imported · duplicates skipped");
        c.go("Saved");
      }}
    >
      <label className="field">
        Open CSV, GPX or KML
        <input
          type="file"
          accept=".csv,.txt,.kml,.gpx"
          onChange={(e) => read(e.target.files![0])}
        />
      </label>
      {err && <small>{err}</small>}
      <label className="field">
        One place per line, optionally with coordinates
        <textarea
          required
          rows={5}
          name="names"
          value={raw}
          onChange={(e) => set(e.target.value)}
          placeholder="Central Park,40.7812,-73.9665"
        />
      </label>
      {cols.length > 0 && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={header}
              onChange={(e) => setHeader(e.target.checked)}
            />
            First row contains column names
          </label>
          <div className="fields">
            {fields.map((v, i) => (
              <label className="field" key={i}>
                {["Name", "Latitude", "Longitude", "Address"][i]}
                <select
                  value={v}
                  onChange={(e) =>
                    select(
                      fields.map((v, j) => (j === i ? +e.target.value : v)),
                    )
                  }
                >
                  {options.map(([k, s]) => (
                    <option key={k} value={k}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="options">
            <b>{rows.length} rows · first five shown</b>
            {rows.slice(0, 5).map((row, i) => (
              <p key={i}>
                {fields
                  .map((k) => row[k])
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ))}
            <small>Unmapped fields and duplicates are skipped.</small>
          </div>
        </>
      )}
      <Field
        name="list"
        label="List"
        options={c.t.lists.map((v: any, i: number) => [i, v.title])}
      />
    </Form>
  );
}

export function OfflineCheck({ t }: { t: Trip }) {
  const [report, say] = useState("Checking saved files…"),
    [storage, mark] = useState("");
  async function check() {
    try {
      let ok = 0;
      for (let x of t.files) {
        let v = await get("file:" + x.id);
        if (v && v.size === x.size && (await v.arrayBuffer())) ok++;
      }
      let shell = isMacApp
        ? "Installed Mac app"
        : isPhone
          ? "Installed iPhone app"
          : native
            ? "Installed app"
            : location.protocol === "file:"
              ? "Local HTML file"
              : typeof caches !== "undefined" &&
                  navigator.serviceWorker?.controller &&
                  (await caches.match("/"))
                ? "App cached"
                : "App cache not confirmed. Reload online and check again.";
      say(
        shell +
          " · " +
          ok +
          " of " +
          t.files.length +
          " documents readable · " +
          t.days.length +
          " days · " +
          t.bookings.length +
          " bookings",
      );
    } catch {
      say("Check incomplete. Review the files below.");
    }
  }
  useEffect(() => {
    check();
  }, [t]);
  return (
    <div className="stack">
      <div className="info">{report}</div>
      <button className="secondary" onClick={check}>
        Recheck offline access
      </button>
      {!isApple && navigator.storage?.persist && (
        <button
          className="text"
          onClick={async () => {
            try {
              mark(
                (await navigator.storage.persist())
                  ? "Persistent storage granted. Keep a separate backup."
                  : "Storage can still be cleared. Keep a separate backup.",
              );
            } catch {
              mark("Persistent storage unavailable.");
            }
          }}
        >
          Request persistent storage
        </button>
      )}
      {storage && <small>{storage}</small>}
    </div>
  );
}

export function Clip({ c }: any) {
  const m = c.modal;
  return (
    <Form
      cta="Save to list"
      submit={(f: FormData) => {
        const url = String(f.get("url") || "").trim(),
          name = String(f.get("title") || "").trim();
        if (!name || (url && !webURL(url)))
          throw Error("Provide a name and an optional HTTPS link.");
        c.edit((t: Trip) => {
          let list = t.lists[Number(f.get("list"))];
          let v =
            t.places.find((p) => p.url === url && p.name === name) ||
            addVenue(t, {
              id: uid(),
              name,
              url,
              address: "",
              kind: "Place",
              memo: String(f.get("memo") || ""),
            });
          if (!list.ids.includes(v.id)) list.ids.push(v.id);
        });
        c.go("Saved");
      }}
    >
      <p>
        Review the link and selected text before saving to {c.t.name}. The site
        will not be fetched.
      </p>
      <Field name="title" label="Place or idea" required value={m.title} />
      <Field name="url" type="url" label="Source link" value={m.url} />
      <Field multiline name="memo" label="Notes" value={m.memo} />
      <Field
        name="list"
        label="List"
        options={c.t.lists.map((v: any, i: number) => [i, v.title])}
      />
    </Form>
  );
}
