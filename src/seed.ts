import {
  blankDay,
  newTrip,
  roads,
  roadID,
  uid,
  visit,
  type Venue,
} from "./domain";
import paths from "./routes.json";
const assets = import.meta.glob("./images/*.jpg", {
  eager: true,
  import: "default",
}) as Record<string, string>;
export const img = (id = "") =>
  id.startsWith("data:image/") ? id : assets["./images/" + id + ".jpg"];
const catalog: any[][] = [
  [
    "Eiffel Tower",
    48.8584,
    2.2945,
    "Landmark",
    "Champ de Mars, 7th arrondissement",
    "1",
  ],
  [
    "Arc de Triomphe",
    48.8738,
    2.295,
    "Monument",
    "Place Charles de Gaulle, 8th arrondissement",
    "p1",
  ],
  [
    "Tuileries Garden",
    48.8635,
    2.326,
    "Park",
    "Place de la Concorde, 1st arrondissement",
    "p23",
  ],
  [
    "Louvre Museum",
    48.8606,
    2.3358,
    "Museum",
    "Rue de Rivoli, 1st arrondissement",
    "p6",
  ],
  [
    "Notre-Dame Cathedral",
    48.853,
    2.3499,
    "Cathedral",
    "Île de la Cité, 4th arrondissement",
    "p15",
  ],
  [
    "Musée d’Orsay",
    48.86,
    2.3266,
    "Museum",
    "Esplanade Valéry Giscard d’Estaing",
    "p10",
  ],
  [
    "Luxembourg Gardens",
    48.8462,
    2.3372,
    "Park",
    "Rue de Médicis, Paris",
    "p7",
  ],
  [
    "Café de Flore",
    48.8541,
    2.3326,
    "Café",
    "172 Boulevard Saint-Germain",
    "5",
  ],
  [
    "Sacré-Cœur",
    48.8867,
    2.3431,
    "Cathedral",
    "35 Rue du Chevalier de la Barre",
    "p20",
  ],
  ["Montmartre", 48.8865, 2.34, "Neighborhood", "18th arrondissement", "16"],
  [
    "Pont Alexandre III",
    48.8638,
    2.3135,
    "Landmark",
    "Pont Alexandre III, Paris",
    "7",
  ],
  [
    "Le Marais",
    48.8575,
    2.3606,
    "Neighborhood",
    "3rd and 4th arrondissements",
    "p17",
  ],
  ["Sainte-Chapelle", 48.8554, 2.345, "Cathedral", "10 Boulevard du Palais"],
  ["Panthéon", 48.8462, 2.3464, "Monument", "Place du Panthéon"],
  ["Place des Vosges", 48.8556, 2.366, "Park", "Place des Vosges"],
  ["Palais Garnier", 48.8719, 2.3316, "Landmark", "Place de l’Opéra"],
  ["Champ de Mars", 48.8556, 2.2986, "Park", "7th arrondissement", "28"],
  [
    "Rue de l’Université",
    48.8591,
    2.2975,
    "Viewpoint",
    "7th arrondissement",
    "22",
  ],
  ["Palais de Chaillot", 48.862, 2.2889, "Viewpoint", "Place du Trocadéro"],
  ["Place de la Concorde", 48.8656, 2.3212, "Landmark", "8th arrondissement"],
  [
    "Central Park",
    40.7812,
    -73.9665,
    "Park",
    "Manhattan, New York",
    "",
    "America/New_York",
  ],
  [
    "Times Square",
    40.758,
    -73.9855,
    "Landmark",
    "Manhattan, New York",
    "",
    "America/New_York",
  ],
  [
    "Tower Bridge",
    51.5055,
    -0.0754,
    "Landmark",
    "London, England",
    "",
    "Europe/London",
  ],
  [
    "British Museum",
    51.5194,
    -0.127,
    "Museum",
    "London, England",
    "",
    "Europe/London",
  ],
  ["Colosseum", 41.8902, 12.4922, "Landmark", "Rome, Italy", "", "Europe/Rome"],
  [
    "Trevi Fountain",
    41.9009,
    12.4833,
    "Landmark",
    "Rome, Italy",
    "",
    "Europe/Rome",
  ],
  [
    "Shibuya Crossing",
    35.6595,
    139.7005,
    "Landmark",
    "Tokyo, Japan",
    "",
    "Asia/Tokyo",
  ],
  ["Sensō-ji", 35.7148, 139.7967, "Landmark", "Tokyo, Japan", "", "Asia/Tokyo"],
];
export const paris: Venue[] = catalog.map(
  ([name, lat, lng, kind, address, pic, zone], i) => ({
    id: "guide-" + i,
    name,
    lat,
    lng,
    kind,
    address,
    pic,
    zone: zone || "Europe/Paris",
  }),
);
paths.forEach((r, i) => (roads[roadID(paris[i], paris[i + 1], "Walk")] = r));
export function sample() {
  const t = newTrip(
    "Paris, France",
    "Paris, France",
    "2027-06-12",
    5,
    "Europe/Paris",
    ["Me", "Alex", "Jamie"],
    "EUR",
  );
  t.sample = true;
  t.places = structuredClone(paris.slice(0, 20));
  t.members.forEach((m, i) => (m.pic = ["10", "20", "8"][i]));
  t.cover = "cover";
  const data: any[][] = [
    [
      [0, "09:00", 90, false],
      [1, "11:00", 50],
      [2, "12:30", 60],
      [3, "14:00", 120, true],
      [4, "16:30", 60],
    ],
    [
      [7, "09:00", 45],
      [5, "10:30", 120, true],
      [10, "13:15", 45],
    ],
    [
      [8, "09:00", 50],
      [9, "10:00", 90],
      [15, "12:30", 60],
    ],
    [
      [11, "09:00", 60],
      [14, "10:30", 45],
      [12, "12:00", 40],
    ],
    [
      [13, "09:00", 40],
      [6, "10:00", 90],
    ],
  ];
  t.days.forEach((d, i) => {
    d.title = [
      "Paris essentials",
      "Art & the Seine",
      "Montmartre",
      "Le Marais",
      "The Latin Quarter",
    ][i];
    d.stops = data[i].map(([k, a, m, f]) => visit(paris[k], a, m, !!f));
  });
  t.lists[0].ids = [17, 18, 16, 7, 10, 5].map((i) => paris[i].id);
  t.budget = 2200;
  const shares = Object.fromEntries(t.members.map((m) => [m.id, 1]));
  t.costs = [
    {
      id: uid(),
      label: "Hotel · four nights",
      category: "Stay",
      amount: 960,
      paid: 320,
      rate: 1,
      currency: "EUR",
      date: t.date,
      due: "2027-06-16",
      by: t.members[0].id,
      shares,
    },
    {
      id: uid(),
      label: "Museum tickets",
      category: "Activities",
      amount: 75,
      paid: 75,
      rate: 1,
      currency: "EUR",
      date: t.date,
      due: "",
      by: t.members[1].id,
      shares,
    },
  ];
  t.todos = [
    "Download tickets",
    "Check passports",
    "Pack walking shoes",
    "Bring a power adapter",
  ].map((name, i) => ({
    id: uid(),
    name,
    list: i < 2 ? "Before departure" : "Packing",
    done: i === 0,
    who: "",
  }));
  t.bookings = [
    {
      id: uid(),
      name: "Paris hotel",
      type: "Stay",
      date: t.date,
      end: "2027-06-16",
      time: "15:00",
      finish: "11:00",
      ref: "EXAMPLE",
      note: "Sample reservation",
      files: [],
    },
  ];
  return t;
}
