import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";

export type Base = "satellite" | "dark";

const CARTO = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const SATELLITE = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg";
const DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

type Shape = { type: "FeatureCollection"; features: { type: "Feature"; properties: Record<string, string>; geometry: { type: string; coordinates: unknown } }[] };

export interface Geo {
  districts: Shape;
  kerala: Shape;
  bounds: Record<string, [number, number, number, number]>;
}

let geo: Promise<Geo> | null = null;
let carto: Promise<StyleSpecification | null> | null = null;

const file = async <T>(url: string): Promise<T> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json() as Promise<T>;
};

export const districtName = (p: Record<string, string>) => p.name ?? p.district ?? p.NAME_2 ?? "";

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
  geo ??= Promise.all([file<Shape>("/geo/districts.geojson"), file<{ geometries: { type: string; coordinates: unknown }[] }>("/geo/kerala.geojson")])
    .then(([districts, kerala]) => ({
      districts,
      kerala: { type: "FeatureCollection" as const, features: kerala.geometries.map((geometry) => ({ type: "Feature" as const, properties: {}, geometry })) },
      bounds: Object.fromEntries(districts.features.map((f) => [districtName(f.properties), extent(f.geometry.coordinates, [180, 90, -180, -90])])),
    }))
    .catch((e) => {
      geo = null;
      throw e;
    });
  return geo;
}

/** Everything outside Kerala, so the state stands out from its neighbours. */
function outside(kerala: Shape) {
  const world = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const rings = kerala.features.flatMap((f) =>
    (f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [f.geometry.coordinates as number[][][]]).map((p) => p[0]!),
  );
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [world, ...rings] } };
}

/** The street map's own city names thin out at this scale, and drop some of Kerala's largest cities. */
const CITIES: [string, number, number][] = [
  ["Kasaragod", 74.99, 12.5],
  ["Kannur", 75.37, 11.87],
  ["Kozhikode", 75.78, 11.26],
  ["Palakkad", 76.65, 10.78],
  ["Thrissur", 76.21, 10.53],
  ["Kochi", 76.27, 9.97],
  ["Alappuzha", 76.33, 9.49],
  ["Kollam", 76.6, 8.89],
  ["Thiruvananthapuram", 76.95, 8.51],
];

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
      attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX (modified Copernicus Sentinel data 2020)',
    },
    dem: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 12, encoding: "terrarium", attribution: "Elevation: Mapzen, SRTM" },
    hills: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 12, encoding: "terrarium" },
    districts: { type: "geojson", data: g.districts as never, attribution: "Districts: geoBoundaries" },
    kerala: { type: "geojson", data: g.kerala as never },
    outside: { type: "geojson", data: outside(g.kerala) as never },
    cities: {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: CITIES.map(([name, lon, lat]) => ({ type: "Feature", properties: { name }, geometry: { type: "Point", coordinates: [lon, lat] } })),
      },
    },
    focus: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    ...streets?.sources,
  };

  const layers: LayerSpecification[] = [{ id: "back", type: "background", paint: { "background-color": "#070d18" } }];
  const font = ((streets?.layers ?? []).find((l) => l.id === "place_town")?.layout as { "text-font"?: string[] } | undefined)?.["text-font"];
  const labels = (streets?.layers ?? [])
    .filter((l) => PLACES.test(l.id))
    .map((l) => ({
      ...l,
      ...(/^place_(city|capital|town|villages|suburbs|hamlet)/.test(l.id) && { minzoom: Math.max(8.4, l.minzoom ?? 0) }),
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
    layers.push(...((streets?.layers ?? []).filter((l) => l.type !== "symbol" && l.type !== "background") as LayerSpecification[]), {
      id: "hills",
      type: "hillshade",
      source: "hills",
      paint: { "hillshade-exaggeration": 0.3, "hillshade-shadow-color": "#02060d", "hillshade-highlight-color": "#33507a", "hillshade-accent-color": "#0b1b30" },
    });
  }

  const picked = ["==", ["get", "name"], region] as never;
  layers.push(
    { id: "outside", type: "fill", source: "outside", paint: { "fill-color": "#060b15", "fill-opacity": base === "satellite" ? 0.58 : 0.5 } },
    { id: "wash", type: "fill", source: "kerala", paint: { "fill-color": "#2a8fe0", "fill-opacity": base === "satellite" ? 0.07 : 0.1 } },
    { id: "district-fill", type: "fill", source: "districts", filter: picked, paint: { "fill-color": "#4ea8ff", "fill-opacity": 0.14 } },
    {
      id: "district-line",
      type: "line",
      source: "districts",
      paint: { "line-color": "#a8d4ff", "line-opacity": 0.3, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.6, 10, 1.4] },
    },
    { id: "border-glow", type: "line", source: "kerala", paint: { "line-color": "#4aa8ff", "line-opacity": 0.55, "line-width": 9, "line-blur": 8 } },
    { id: "border", type: "line", source: "kerala", paint: { "line-color": "#d3ebff", "line-opacity": 0.9, "line-width": 1.3 } },
    { id: "district-picked", type: "line", source: "districts", filter: picked, paint: { "line-color": "#8fd0ff", "line-width": 2.2 } },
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
      maxzoom: 8.4,
      layout: {
        "text-field": ["get", "name"],
        "text-font": font,
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11.5, 8, 14],
        "text-anchor": "right",
        "text-offset": [-0.9, 0],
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
