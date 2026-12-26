import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import { Box, Locate, Minus, Plus, Satellite, SquareDashed, TriangleAlert } from "lucide-react";
import { Map as GLMap, Marker, setWorkerUrl, AttributionControl, type GeoJSONSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cluster } from "@/lib/cluster";
import { byUrgency, headline, isOpen, people, PRIORITIES, PRIORITY, STATUS } from "@/lib/format";
import type { Incident, Team } from "@/lib/types";
import { cx, IconButton, PriorityBadge } from "../ui";
import { buildStyle, circle, districtName, loadGeo, type Base } from "./style";

setWorkerUrl(workerUrl);

const KERALA: [number, number, number, number] = [74.86, 8.28, 77.42, 12.8];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Props {
  incidents: Incident[];
  teams?: Team[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  region: string;
  onRegion?: (district: string) => void;
  /** Space covered by panels laid over the map. */
  inset?: { left?: number; right?: number; top?: number; bottom?: number };
  className?: string;
  /** The larger map opens tilted, over real terrain. */
  relief?: boolean;
}

const teamIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 21c.6.5 1.200 1 2.500 1 2.500 0 2.500-2 5-2 1.300 0 1.900.5 2.500 1 .6.5 1.200 1 2.500 1 2.500 0 2.500-2 5-2 1.300 0 1.900.5 2.500 1"/><path d="M19.400 20A11.600 11.600 0 0 0 21 14l-9-4-9 4c0 2.900.9 5.300 2.800 7.800"/><path d="M12 10V2"/></svg>`;

export default function ReliefMap({ incidents, teams = [], selected, onSelect, region, onRegion, inset, className, relief }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<GLMap | null>(null);
  const pins = useRef(new Map<string, { marker: Marker; sign: string }>());
  const teamPins = useRef(new Map<string, Marker>());
  const [base, setBase] = useState<Base>("satellite");
  const [tilted, setTilted] = useState(!!relief);
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [stack, setStack] = useState<{ ids: string[]; x: number; y: number } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const placed = useMemo(() => incidents.filter((i) => i.location.lat !== null && i.location.lon !== null), [incidents]);
  const latest = useRef({ placed, selected, onSelect, onRegion, region, base, tilted, inset });
  latest.current = { placed, selected, onSelect, onRegion, region, base, tilted, inset };

  const pad = useCallback(() => {
    const i = latest.current.inset;
    return { left: 24 + (i?.left ?? 0), right: 24 + (i?.right ?? 0), top: 24 + (i?.top ?? 0), bottom: 24 + (i?.bottom ?? 0) };
  }, []);

  const home = useCallback(
    async (instant?: boolean) => {
      const m = map.current;
      if (!m) return;
      const district = latest.current.region;
      const box = district ? (await loadGeo()).bounds[district] : undefined;
      const tilt = latest.current.tilted;
      const view = m.cameraForBounds(box ?? KERALA, { padding: pad(), bearing: tilt ? 14 : 0 });
      if (!view) return;
      // Tilting pushes the far end away, so there is room to come closer.
      const camera = { ...view, zoom: (view.zoom ?? 6.5) + (tilt ? 0.25 : 0), pitch: tilt ? 46 : 0 };
      if (instant || calm()) m.jumpTo(camera);
      else m.easeTo({ ...camera, duration: 900 });
    },
    [pad],
  );

  /** Redraw the pins. Groups depend on the zoom, so this also runs whenever the map moves. */
  const draw = useCallback(() => {
    const m = map.current;
    if (!m) return;
    const { placed, selected } = latest.current;
    const byId = new Map(placed.map((i) => [i.id, i]));
    const groups = cluster(
      placed.map((i) => {
        const p = m.project([i.location.lon!, i.location.lat!]);
        return { id: i.id, x: p.x, y: p.y, weight: (isOpen(i) ? 1000 : 0) + i.score };
      }),
      30,
      selected,
    );
    const keep = new Set<string>();
    for (const g of groups) {
      keep.add(g.key);
      const members = g.ids.map((id) => byId.get(id)!).sort(byUrgency);
      const lead = members[0]!;
      const many = members.length > 1;
      const at: [number, number] = many
        ? [members.reduce((s, i) => s + i.location.lon!, 0) / members.length, members.reduce((s, i) => s + i.location.lat!, 0) / members.length]
        : [lead.location.lon!, lead.location.lat!];
      const open = members.some(isOpen);
      const picked = !many && lead.id === selected;
      const sign = [g.ids.join(), lead.priority, lead.score, open, picked, lead.status, people(lead), at.join()].join("|");
      const had = pins.current.get(g.key);
      if (had?.sign === sign) continue;
      had?.marker.remove();

      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "rr-pin";
      pin.dataset.picked = String(picked);
      pin.dataset.closed = String(!open);
      pin.dataset.pulse = String(open && lead.priority === "critical" && lead.status === "pending_review");
      pin.dataset.ids = g.ids.join(" ");
      pin.style.setProperty("--tone", open ? PRIORITY[lead.priority].color : "#2DD4A0");
      pin.style.setProperty("--size", many ? "26px" : `${{ critical: 19, high: 16, medium: 14, low: 12 }[lead.priority]}px`);
      const ring = document.createElement("span");
      ring.className = "rr-ring";
      const dot = document.createElement("span");
      dot.className = "rr-dot";
      if (many) dot.textContent = String(members.length);
      const tip = document.createElement("span");
      tip.className = "rr-tip";
      const title = document.createElement("span");
      title.textContent = many ? `${members.length} incidents here` : headline(lead);
      const detail = document.createElement("small");
      detail.textContent = many
        ? `Highest: ${PRIORITY[lead.priority].name.toLowerCase()}`
        : `${lead.id}, ${PRIORITY[lead.priority].name.toLowerCase()}, ${people(lead).toLowerCase()}`;
      tip.append(title, detail);
      pin.append(ring, dot, tip);
      pin.setAttribute(
        "aria-label",
        many
          ? `${members.length} incidents here, highest priority ${PRIORITY[lead.priority].name.toLowerCase()}`
          : `${headline(lead)}. ${lead.id}, ${PRIORITY[lead.priority].name} priority, ${people(lead)}, ${STATUS[lead.status]}`,
      );
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!many) {
          setStack(null);
          latest.current.onSelect(lead.id);
          return;
        }
        const lons = members.map((i) => i.location.lon!);
        const lats = members.map((i) => i.location.lat!);
        const spread = Math.hypot(Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats)) * 111;
        if (spread < 1.2 || m.getZoom() > 12) {
          const p = m.project(at);
          setStack({ ids: g.ids, x: p.x, y: p.y });
        } else
          m.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], {
            padding: { top: 90, bottom: 90, left: 90 + (latest.current.inset?.left ?? 0), right: 90 + (latest.current.inset?.right ?? 0) },
            maxZoom: 13,
            duration: calm() ? 0 : 700,
          });
      });
      const marker = new Marker({ element: pin }).setLngLat(at).addTo(m);
      pin.style.zIndex = picked ? "3" : open ? "2" : "1";
      pins.current.set(g.key, { marker, sign });
    }
    for (const [key, p] of pins.current) {
      if (keep.has(key)) continue;
      p.marker.remove();
      pins.current.delete(key);
    }
  }, []);

  // One map for the life of the component.
  useEffect(() => {
    if (!host.current) return;
    let gone = false;
    const known = pins.current;
    const known2 = teamPins.current;
    setProblem(null);
    void (async () => {
      try {
        const style = await buildStyle(latest.current.base, latest.current.region);
        if (gone || !host.current) return;
        const m = new GLMap({
          container: host.current,
          style,
          bounds: KERALA,
          fitBoundsOptions: { padding: pad() },
          maxBounds: [66, 3, 86, 18],
          minZoom: 5,
          maxZoom: 15,
          maxPitch: 68,
          attributionControl: false,
          cooperativeGestures: false,
          canvasContextAttributes: { antialias: true },
        });
        map.current = m;
        m.addControl(new AttributionControl({ compact: true }), "bottom-right");
        m.on("load", () => {
          if (latest.current.tilted) m.setTerrain({ source: "dem", exaggeration: 1.7 });
          void home(true);
          host.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
          setReady(true);
          draw();
        });
        m.on("moveend", draw);
        m.on("zoom", draw);
        m.on("movestart", () => setStack(null));
        m.on("click", "outside", () => latest.current.onRegion?.(""));
        m.on("dblclick", (e) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: ["district-hit"].filter((l) => m.getLayer(l)) })[0];
          if (hit && latest.current.onRegion) {
            e.preventDefault();
            latest.current.onRegion(districtName(hit.properties as Record<string, string>));
          }
        });
        m.on("error", (e) => {
          if (!m.isStyleLoaded() && /style|webgl/i.test(e.error?.message ?? "")) setProblem(e.error.message);
        });
      } catch (e) {
        if (!gone) setProblem((e as Error).message);
      }
    })();
    return () => {
      gone = true;
      known.clear();
      known2.clear();
      map.current?.remove();
      map.current = null;
      setReady(false);
    };
  }, [attempt, draw, home, pad]);

  useEffect(() => draw(), [placed, selected, draw, ready]);

  // Switch between satellite and street styles.
  const shownBase = useRef<Base>(base);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || shownBase.current === base) return;
    shownBase.current = base;
    void buildStyle(base, latest.current.region).then((style) => {
      m.setStyle(style, { diff: false });
      m.once("style.load", () => {
        if (latest.current.tilted) m.setTerrain({ source: "dem", exaggeration: 1.7 });
        focus();
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    m.setTerrain(tilted ? { source: "dem", exaggeration: 1.7 } : null);
    void home();
  }, [tilted, ready, home]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const layer of ["district-fill", "district-picked"]) if (m.getLayer(layer)) m.setFilter(layer, ["==", ["get", "name"], region]);
    void home();
  }, [region, ready, home]);

  /** Draw how precise the picked position is, and the line to its team. */
  const picked = placed.find((i) => i.id === selected);
  const team = picked && teams.find((t) => t.id === (picked.team_id ?? picked.options[0]?.team_id));
  const focus = () => {
    const source = map.current?.getSource("focus") as GeoJSONSource | undefined;
    if (!source) return;
    const features: object[] = [];
    if (picked) {
      const { lon, lat, radius_km } = picked.location;
      if (radius_km)
        features.push({
          type: "Feature",
          properties: { kind: "area", color: PRIORITY[picked.priority].color },
          geometry: { type: "Polygon", coordinates: [circle(lon!, lat!, radius_km)] },
        });
      if (team && picked.team_id)
        features.push({
          type: "Feature",
          properties: { kind: "route" },
          geometry: {
            type: "LineString",
            coordinates: [
              [team.lon, team.lat],
              [lon!, lat!],
            ],
          },
        });
    }
    source.setData({ type: "FeatureCollection", features } as never);
  };
  useEffect(focus);

  // Bring a picked incident into view without changing the zoom more than needed.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !picked) return;
    const at: [number, number] = [picked.location.lon!, picked.location.lat!];
    const p = m.project(at);
    const box = m.getContainer().getBoundingClientRect();
    const i = pad();
    if (p.x < i.left + 30 || p.x > box.width - i.right - 30 || p.y < i.top + 30 || p.y > box.height - i.bottom - 30)
      m.easeTo({ center: at, padding: pad(), duration: calm() ? 0 : 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked?.id, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const keep = new Set<string>();
    for (const t of teams) {
      const show = !picked || t.id === team?.id;
      if (!show) continue;
      keep.add(t.id);
      if (teamPins.current.has(t.id)) continue;
      const el = document.createElement("div");
      el.className = "rr-team";
      el.title = `${t.name} (demonstration roster)`;
      el.innerHTML = teamIcon;
      teamPins.current.set(t.id, new Marker({ element: el, offset: [0, -18] }).setLngLat([t.lon, t.lat]).addTo(m));
    }
    for (const [id, marker] of teamPins.current) {
      if (keep.has(id)) continue;
      marker.remove();
      teamPins.current.delete(id);
    }
  }, [teams, picked, team, ready]);

  const counts = useMemo(() => Object.fromEntries(PRIORITIES.map((p) => [p, placed.filter((i) => i.priority === p && isOpen(i)).length])), [placed]);
  const missing = useMemo(() => incidents.filter((i) => isOpen(i) && !placed.includes(i)).length, [incidents, placed]);
  const zoom = (by: number) => map.current?.easeTo({ zoom: map.current.getZoom() + by, duration: calm() ? 0 : 250 });

  return (
    <div className={cx("isolate overflow-hidden bg-[#070d18]", className)}>
      <div ref={host} className="size-full" role="region" aria-label="Map of Kerala showing incidents" />
      {!ready && !problem && (
        <div className="absolute inset-0 grid place-items-center" role="status">
          <p className="text-xs text-ink2 motion-safe:animate-pulse">Loading the map</p>
        </div>
      )}
      {problem && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-panel p-6 text-center" role="alert">
          <div>
            <TriangleAlert className="mx-auto mb-3 size-6 text-warn" aria-hidden />
            <p className="font-medium">Unable to load the map.</p>
            <p className="mt-1 max-w-[40ch] text-xs text-ink2">Incidents are still listed in the queue. Check your connection, or turn on hardware acceleration in the browser.</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="press mt-4 h-9 rounded-control border border-line bg-panel2 px-4 font-medium hover:bg-hover">
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="absolute z-[5] flex flex-col gap-2" style={{ left: 12 + (inset?.left ?? 0), bottom: 12 + (inset?.bottom ?? 0) }}>
        <div className="flex flex-col rounded-[11px] border border-line bg-panel">
          <IconButton label="Zoom in" icon={Plus} className="max-md:size-11" onClick={() => zoom(1)} />
          <span className="mx-2 h-px bg-line" />
          <IconButton label="Zoom out" icon={Minus} className="max-md:size-11" onClick={() => zoom(-1)} />
          <span className="mx-2 h-px bg-line" />
          <IconButton label={region ? `Fit ${region}` : "Fit Kerala"} icon={Locate} className="max-md:size-11" onClick={() => void home()} />
        </div>
        <div className="flex flex-col rounded-[11px] border border-line bg-panel">
          <IconButton
            label={tilted ? "Flat view" : "3D terrain"}
            icon={Box}
            aria-pressed={tilted}
            className={cx("max-md:size-11", tilted && "text-[#7cc8ff]")}
            onClick={() => setTilted((v) => !v)}
          />
          <span className="mx-2 h-px bg-line" />
          <IconButton
            label={base === "satellite" ? "Street map" : "Satellite"}
            icon={base === "satellite" ? SquareDashed : Satellite}
            className="max-md:size-11"
            onClick={() => setBase((b) => (b === "satellite" ? "dark" : "satellite"))}
          />
        </div>
      </div>

      <ul
        aria-label="Open incidents on the map by priority"
        className="pointer-events-none absolute z-[5] rounded-[11px] border border-line bg-panel px-3 py-2 text-xs"
        style={{ right: 12 + (inset?.right ?? 0), top: 12 + (inset?.top ?? 0) }}
      >
        {PRIORITIES.map((p) => (
          <li key={p} className="flex h-6 items-center gap-2 text-ink2">
            <span className="size-2.5 rounded-full" style={{ background: PRIORITY[p].color }} />
            {PRIORITY[p].name}
            <span className="ml-auto pl-3 font-semibold text-ink tabular-nums">{counts[p]}</span>
          </li>
        ))}
        {missing > 0 && <li className="mt-1 border-t border-sep pt-1.5 pb-0.5 text-[11px] text-ink3">{missing} without a place</li>}
      </ul>

      {stack && (
        <div
          className="arrive absolute z-10 w-60 -translate-x-1/2 rounded-card border border-line2 bg-raised p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)]"
          style={{
            left: Math.max(130, Math.min(stack.x, (host.current?.clientWidth ?? 400) - 130)),
            top: Math.max(8, Math.min(stack.y + 20, (host.current?.clientHeight ?? 400) - 210)),
          }}
        >
          <p className="px-2 pt-1 pb-1.5 text-xs text-ink2">{stack.ids.length} incidents at this place</p>
          <ul className="scroll max-h-44">
            {incidents
              .filter((i) => stack.ids.includes(i.id))
              .sort(byUrgency)
              .map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-hover"
                    onClick={() => {
                      setStack(null);
                      onSelect(i.id);
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{people(i)}</span>
                      <span className="block text-[11px] text-ink2">{i.id}</span>
                    </span>
                    <PriorityBadge value={i.priority} />
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
