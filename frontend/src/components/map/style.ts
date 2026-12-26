import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";

export type Base = "satellite" | "dark";

const CARTO = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const SATELLITE = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg";
const DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export type Shape = { type: "FeatureCollection"; features: { type: "Feature"; properties: Record<string, string>; geometry: { type: string; coordinates: unknown } }[] };

export interface Geo {
  india: Shape;
  states: Shape;
  /** West, south, east and north edge of each state. */
  bounds: Record<string, [number, number, number, number]>;
}
/** The mainland with its islands. */
export const INDIA: [number, number, number, number] = [68.1, 6.7, 97.4, 37.1];
/** The farthest points of the country, which leave less empty space around it than the corners of its box. */
export const EDGE: [number, number][] = [
  [68.1, 23.7],
  [74.5, 37.1],
  [80.3, 35.5],
  [97.4, 28.2],
  [93.9, 6.75],
  [77.55, 8.07],
];
/** Districts are a larger file, so they load when someone comes close enough to see them. */
export const DISTRICTS = "/geo/districts.geojson";
export const CLOSE = 5.6;
const nothing = { type: "FeatureCollection", features: [] } as never;

let geo: Promise<Geo> | null = null;
let carto: Promise<StyleSpecification | null> | null = null;

const file = async <T>(url: string): Promise<T> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json() as Promise<T>;
};

function extent(coords: unknown, box: [number, number, number, number]) {
  const c = coords as number[] | unknown[];
  if (typeof c[0] === "number") {
    const [x, y] = c as [number, number];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  } else for (const part of c) extent(part, box);
  return box;
}

export function loadGeo(): Promise<Geo> {
  geo ??= Promise.all([file<Shape>("/geo/states.geojson"), file<{ geometries: { type: string; coordinates: unknown }[] }>("/geo/india.geojson")])
    .then(([states, india]) => ({
      states,
      india: { type: "FeatureCollection" as const, features: india.geometries.map((geometry) => ({ type: "Feature" as const, properties: {}, geometry })) },
      bounds: Object.fromEntries(states.features.map((f) => [f.properties.name!, extent(f.geometry.coordinates, [180, 90, -180, -90])])),
    }))
    .catch((e) => {
      geo = null;
      throw e;
    });
  return geo;
}

/** Everything outside India, so the country stands out from its neighbours. */
function outside(india: Shape) {
  const world = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const rings = india.features.flatMap((f) =>
    (f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [f.geometry.coordinates as number[][][]]).map((p) => p[0]!),
  );
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [world, ...rings] } };
}

/**
 * The street map's own names are uneven across a whole country, so the far view uses these.
 * Earlier rows win when two names would overlap.
 */
const CITIES: [string, number, number][] = [
  ["Delhi", 77.23, 28.65],
  ["Mumbai", 72.88, 19.07],
  ["Kolkata", 88.36, 22.56],
  ["Chennai", 80.28, 13.09],
  ["Bengaluru", 77.59, 12.97],
  ["Hyderabad", 78.46, 17.38],
  ["Guwahati", 91.75, 26.18],
  ["Ahmedabad", 72.59, 23.03],
  ["Patna", 85.14, 25.59],
  ["Thiruvananthapuram", 76.95, 8.49],
  ["Srinagar", 74.81, 34.09],
  ["Bhubaneswar", 85.83, 20.27],
  ["Bhopal", 77.4, 23.25],
  ["Lucknow", 80.92, 26.84],
  ["Jaipur", 75.79, 26.92],
  ["Port Blair", 92.75, 11.67],
  ["Visakhapatnam", 83.32, 17.73],
  ["Nagpur", 79.08, 21.15],
  ["Kochi", 76.26, 9.94],
  ["Dehradun", 78.03, 30.32],
  ["Leh", 77.58, 34.16],
  ["Imphal", 93.94, 24.81],
  ["Panaji", 73.83, 15.5],
  ["Raipur", 81.63, 21.23],
  ["Ranchi", 85.31, 23.34],
  ["Agartala", 91.28, 23.84],
  ["Shimla", 77.17, 31.1],
  ["Pune", 73.86, 18.52],
  ["Surat", 72.83, 21.2],
  ["Vijayawada", 80.65, 16.51],
  ["Madurai", 78.12, 9.92],
  ["Coimbatore", 76.97, 11.01],
  ["Varanasi", 83.01, 25.32],
  ["Jodhpur", 73.01, 26.27],
  ["Shillong", 91.88, 25.57],
  ["Gangtok", 88.61, 27.33],
  ["Itanagar", 93.61, 27.09],
  ["Aizawl", 92.72, 23.73],
  ["Kohima", 94.11, 25.67],
  ["Silchar", 92.8, 24.83],
  ["Dibrugarh", 94.91, 27.48],
  ["Kozhikode", 75.78, 11.25],
  ["Mangaluru", 74.86, 12.92],
  ["Tiruchirappalli", 78.7, 10.82],
  ["Rajkot", 70.79, 22.29],
  ["Indore", 75.83, 22.72],
  ["Amritsar", 74.88, 31.62],
  ["Kolhapur", 74.23, 16.7],
  ["Siliguri", 88.43, 26.71],
  ["Gorakhpur", 83.37, 26.77],
  ["Prayagraj", 81.84, 25.44],
  ["Hubballi", 75.13, 15.35],
];
const FAR = 7.2;

const PLACES = /^(place_|watername_|waterway_label)/;
const ROADS = /^(road|tunnel|bridge)_(mot|trunk|pri|sec)_fill/;

export async function buildStyle(base: Base, region: string): Promise<StyleSpecification> {
  carto ??= file<StyleSpecification>(CARTO).catch(() => {
    carto = null;
    return null;
  });
  const [g, streets] = await Promise.all([loadGeo(), carto]);

  const sources: Record<string, SourceSpecification> = {
    satellite: {
      type: "raster",
      tiles: [SATELLITE],
      tileSize: 256,
      maxzoom: 14,
      attribution: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX (modified Copernicus Sentinel data 2020), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA</a>',
    },
    dem: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 12, encoding: "terrarium", attribution: "Elevation: Mapzen, SRTM" },
    hills: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 12, encoding: "terrarium" },
    districts: { type: "geojson", data: nothing, attribution: "Borders: geoBoundaries" },
    states: { type: "geojson", data: g.states as never },
    india: { type: "geojson", data: g.india as never },
    outside: { type: "geojson", data: outside(g.india) as never },
    cities: {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: CITIES.map(([name, lon, lat], rank) => ({ type: "Feature", properties: { name, rank }, geometry: { type: "Point", coordinates: [lon, lat] } })),
      },
    },
    focus: { type: "geojson", data: nothing },
    ...streets?.sources,
  };

  const layers: LayerSpecification[] = [{ id: "back", type: "background", paint: { "background-color": "#070d18" } }];
  const font = ((streets?.layers ?? []).find((l) => l.id === "place_town")?.layout as { "text-font"?: string[] } | undefined)?.["text-font"];
  const labels = (streets?.layers ?? [])
    .filter((l) => PLACES.test(l.id))
    .map((l) => ({
      ...l,
      ...(/^place_(city|capital|town|villages|suburbs|hamlet)/.test(l.id) && { minzoom: Math.max(FAR, l.minzoom ?? 0) }),
      paint: { ...l.paint, "text-color": /^water/.test(l.id) ? "#7fb2dd" : "#e6eefa", "text-halo-color": "rgba(5,10,20,0.9)", "text-halo-width": 1.3, "text-halo-blur": 0.4 },
    })) as LayerSpecification[];

  if (base === "satellite") {
    layers.push(
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: { "raster-saturation": -0.12, "raster-brightness-max": 0.88, "raster-contrast": 0.14, "raster-fade-duration": 200 },
      },
      {
        id: "hills",
        type: "hillshade",
        source: "hills",
        paint: { "hillshade-exaggeration": 0.42, "hillshade-shadow-color": "#02060d", "hillshade-highlight-color": "#b9d6f5", "hillshade-accent-color": "#0b1b30" },
      },
      ...((streets?.layers ?? [])
        .filter((l) => ROADS.test(l.id))
        .map((l) => ({ ...l, minzoom: Math.max(9, l.minzoom ?? 0), paint: { ...l.paint, "line-color": "#d9c8a0", "line-opacity": 0.4 } })) as LayerSpecification[]),
    );
  } else {
    // The street map draws its own national borders. Ours come from one source on both styles.
    layers.push(...((streets?.layers ?? []).filter((l) => l.type !== "symbol" && l.type !== "background" && !/^boundary/.test(l.id)) as LayerSpecification[]), {
      id: "hills",
      type: "hillshade",
      source: "hills",
      paint: { "hillshade-exaggeration": 0.3, "hillshade-shadow-color": "#02060d", "hillshade-highlight-color": "#33507a", "hillshade-accent-color": "#0b1b30" },
    });
  }

  const picked = ["==", ["get", "name"], region] as never;
  layers.push(
    { id: "outside", type: "fill", source: "outside", paint: { "fill-color": "#060b15", "fill-opacity": base === "satellite" ? 0.58 : 0.5 } },
    { id: "states-fill", type: "fill", source: "states", paint: { "fill-color": "#2a8fe0", "fill-opacity": base === "satellite" ? 0.07 : 0.1 } },
    { id: "state-picked", type: "fill", source: "states", filter: picked, paint: { "fill-color": "#4ea8ff", "fill-opacity": 0.14 } },
    {
      id: "district-line",
      type: "line",
      source: "districts",
      minzoom: CLOSE,
      paint: {
        "line-color": "#a8d4ff",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], CLOSE, 0, CLOSE + 0.6, 0.28],
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 10, 1.4],
      },
    },
    {
      id: "state-line",
      type: "line",
      source: "states",
      paint: {
        "line-color": "#b9dcff",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.3, 7, 0.7],
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 7, 1.2, 10, 2],
      },
    },
    { id: "border-glow", type: "line", source: "india", paint: { "line-color": "#4aa8ff", "line-opacity": 0.55, "line-width": 9, "line-blur": 8 } },
    { id: "border", type: "line", source: "india", paint: { "line-color": "#d3ebff", "line-opacity": 0.9, "line-width": 1.3 } },
    { id: "state-edge", type: "line", source: "states", filter: picked, paint: { "line-color": "#8fd0ff", "line-width": 2.2 } },
    { id: "focus-area", type: "fill", source: "focus", filter: ["==", ["get", "kind"], "area"], paint: { "fill-color": ["get", "color"], "fill-opacity": 0.16 } },
    {
      id: "focus-edge",
      type: "line",
      source: "focus",
      filter: ["==", ["get", "kind"], "area"],
      paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [3, 2] },
    },
    {
      id: "focus-route",
      type: "line",
      source: "focus",
      filter: ["==", ["get", "kind"], "route"],
      layout: { "line-cap": "round" },
      paint: { "line-color": "#6fe3bd", "line-width": 2.4, "line-dasharray": [0.6, 2] },
    },
    ...labels,
  );
  if (font)
    layers.push({
      id: "cities",
      type: "symbol",
      source: "cities",
      maxzoom: FAR,
      // Fewer names from far away, so they stay clear of the pins.
      filter: ["<", ["get", "rank"], ["step", ["zoom"], 14, 4.3, 26, 5.2, 99]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": font,
        "text-size": ["interpolate", ["linear"], ["zoom"], 3.5, 10.5, 7, 13.5],
        "symbol-sort-key": ["get", "rank"],
        "text-padding": 6,
        "text-variable-anchor": ["right", "left", "top", "bottom"],
        "text-radial-offset": 0.8,
      },
      paint: { "text-color": "#eef5ff", "text-halo-color": "rgba(5,10,20,0.9)", "text-halo-width": 1.4, "text-halo-blur": 0.4 },
    });

  return {
    version: 8,
    glyphs: streets?.glyphs ?? undefined,
    sprite: streets?.sprite,
    sources,
    layers,
    sky: {
      "sky-color": "#0a1730",
      "horizon-color": "#1c3a63",
      "fog-color": "#080d18",
      "fog-ground-blend": 0.75,
      "horizon-fog-blend": 0.6,
      "sky-horizon-blend": 0.7,
      "atmosphere-blend": 0.4,
    },
  } as StyleSpecification;
}

/** A circle on the ground, for how sure we are of a position. */
export function circle(lon: number, lat: number, km: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    out.push([lon + ((km / 111.32) * Math.cos(a)) / Math.cos((lat * Math.PI) / 180), lat + (km / 110.57) * Math.sin(a)]);
  }
  return out;
}
