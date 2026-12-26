import type { Incident, Message } from "./types.ts";

/** Running total at `n` evenly spaced moments. Every point comes from a record on the board. */
export function running(rows: { at: number; by: number }[], from: number, to: number, n = 28): number[] {
  const sorted = [...rows].sort((a, b) => a.at - b.at);
  const out: number[] = [];
  let i = 0;
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const t = from + ((to - from) * k) / (n - 1);
    while (i < sorted.length && sorted[i]!.at <= t) sum += sorted[i++]!.by;
    out.push(sum);
  }
  return out;
}

export interface Bucket {
  from: number;
  to: number;
  kept: number;
  filtered: number;
}
export function buckets(messages: Message[], from: number, to: number, n = 24): Bucket[] {
  const width = Math.max(1, (to - from) / n);
  const out = Array.from({ length: n }, (_, k) => ({ from: from + k * width, to: from + (k + 1) * width, kept: 0, filtered: 0 }));
  for (const m of messages) {
    if (m.at < from || m.at > to || m.status === "processing") continue;
    const b = out[Math.min(n - 1, Math.floor((m.at - from) / width))]!;
    if (m.status === "filtered" || m.status === "failed") b.filtered++;
    else b.kept++;
  }
  return out;
}

export function trends(messages: Message[], incidents: Incident[], from: number, to: number) {
  const closed = incidents.filter((i) => i.status === "resolved" || i.status === "dismissed").map((i) => ({ ...i, resolved_at: i.resolved_at ?? i.updated_at }));
  return {
    messages: running(
      messages.map((m) => ({ at: m.at, by: 1 })),
      from,
      to,
    ),
    active: running([...incidents.map((i) => ({ at: i.created_at, by: 1 })), ...closed.map((i) => ({ at: i.resolved_at, by: -1 }))], from, to),
    people: running([...incidents.map((i) => ({ at: i.created_at, by: i.people ?? 0 })), ...closed.map((i) => ({ at: i.resolved_at, by: -(i.people ?? 0) }))], from, to),
    resolved: running(
      closed.filter((i) => i.status === "resolved").map((i) => ({ at: i.resolved_at, by: 1 })),
      from,
      to,
    ),
  };
}
