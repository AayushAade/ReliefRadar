export interface Dot {
  id: string;
  x: number;
  y: number;
  weight: number;
}
export interface Group {
  key: string;
  ids: string[];
  x: number;
  y: number;
}

/** Group dots that would overlap on screen. The most urgent dot anchors each group. */
export function cluster(dots: Dot[], reach: number, alone?: string | null): Group[] {
  const out: (Group & { ax: number; ay: number; solo: boolean })[] = [];
  for (const d of [...dots].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))) {
    const solo = d.id === alone;
    const near = solo ? undefined : out.find((g) => !g.solo && Math.hypot(g.ax - d.x, g.ay - d.y) < reach);
    if (!near) {
      out.push({ key: d.id, ids: [d.id], x: d.x, y: d.y, ax: d.x, ay: d.y, solo });
      continue;
    }
    near.ids.push(d.id);
    near.x += (d.x - near.x) / near.ids.length;
    near.y += (d.y - near.y) / near.ids.length;
  }
  return out.map(({ key, ids, x, y }) => ({ key: ids.length > 1 ? `${key}+${ids.length}` : key, ids, x, y }));
}
