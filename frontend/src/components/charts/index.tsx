import { useId, useMemo, useRef, useState } from "react";
import { clock, number, PRIORITIES, PRIORITY, shortDay } from "@/lib/format";
import type { Bucket } from "@/lib/history";
import type { Priority } from "@/lib/types";

/** Monotone curve, so the line never dips below a value that was not there. */
function curve(points: [number, number][]): string {
  if (!points.length) return "";
  let d = `M${points[0]![0].toFixed(1)},${points[0]![1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    const mid = (x0 + x1) / 2;
    d += `C${mid.toFixed(1)},${y0.toFixed(1)} ${mid.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

export function Sparkline({ values, color, className }: { values: number[]; color: string; className?: string }) {
  const id = useId();
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 38 - (v / max) * 34] as [number, number]);
  const line = curve(pts);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={className} aria-hidden="true">
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity="0.32" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient>
      <path d={`${line}L100,40L0,40Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

const SERIES = { kept: { name: "Asks for help", color: "#2F9BEA" }, filtered: { name: "Filtered out", color: "#6B7C95" } } as const;

/** Messages over time, with a crosshair on hover and arrow keys. */
export function Trend({ data, height = 150, days }: { data: Bucket[]; height?: number; days?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(4, ...data.map((b) => Math.max(b.kept, b.filtered)));
  const max = Math.ceil(top / 4) * 4;
  const W = 400;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * W;
  const y = (v: number) => height - 4 - (v / max) * (height - 14);
  const line = (key: "kept" | "filtered") => curve(data.map((b, i) => [x(i), y(b[key])]));
  const label = (t: number) => (days ? `${shortDay(t)}, ${clock(t)}` : clock(t));
  const hot = at === null ? null : data[at];
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink2">
        {Object.values(SERIES).map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </figcaption>
      <div className="flex gap-2">
        <div className="relative w-5 shrink-0 text-right text-[10px] text-ink3 tabular-nums" style={{ height }} aria-hidden>
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: y(v) }}>
              {v}
            </span>
          ))}
        </div>
        <div
          ref={box}
          className="relative min-w-0 flex-1 rounded-sm"
          tabIndex={0}
          role="img"
          aria-label={`Messages over time. ${number(data.reduce((s, b) => s + b.kept, 0))} asked for help and ${number(data.reduce((s, b) => s + b.filtered, 0))} were filtered out in this period.`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setAt(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1)))));
          }}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            setAt((v) => Math.max(0, Math.min(data.length - 1, (v ?? data.length) + step)));
          }}
        >
          <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }} aria-hidden="true">
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={SERIES.kept.color} stopOpacity="0.34" />
              <stop offset="1" stopColor={SERIES.kept.color} stopOpacity="0.02" />
            </linearGradient>
            {[0, 0.5, 1].map((f) => (
              <line key={f} x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} stroke="#1C2A3D" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${line("kept")}L${W},${height - 4}L0,${height - 4}Z`} fill={`url(#${id})`} />
            <path d={line("filtered")} fill="none" stroke={SERIES.filtered.color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <path d={line("kept")} fill="none" stroke={SERIES.kept.color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {hot && at !== null && (
            <>
              <span className="pointer-events-none absolute top-0 bottom-1 w-px bg-line2" style={{ left: `${(x(at) / W) * 100}%` }} />
              {(["filtered", "kept"] as const).map((k) => (
                <span
                  key={k}
                  className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-panel"
                  style={{ left: `${(x(at) / W) * 100}%`, top: y(hot[k]), background: SERIES[k].color }}
                />
              ))}
              <div
                className={`pointer-events-none absolute top-1 z-10 w-max rounded-lg border border-line2 bg-raised px-2.5 py-2 text-xs shadow-lg ${at > data.length / 2 ? "-translate-x-[calc(100%+10px)]" : "translate-x-2.5"}`}
                style={{ left: `${(x(at) / W) * 100}%` }}
              >
                <p className="mb-1 text-ink2">
                  {label(hot.from)} to {clock(hot.to)}
                </p>
                <p className="tabular-nums">
                  <b className="font-semibold">{hot.kept}</b> asked for help
                </p>
                <p className="tabular-nums">
                  <b className="font-semibold">{hot.filtered}</b> filtered out
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="mt-1 ml-7 flex justify-between text-[10px] text-ink3 tabular-nums" aria-hidden>
        {[0, 0.5, 1].map((f) => {
          const b = data[Math.round(f * (data.length - 1))];
          return <span key={f}>{b ? label(f === 1 ? b.to : b.from) : ""}</span>;
        })}
      </div>
    </figure>
  );
}

/** Open incidents by priority. The legend carries the numbers, so colour is never the only cue. */
export function PriorityRing({ counts, onPick }: { counts: Record<Priority, number>; onPick?: (p: Priority) => void }) {
  const total = PRIORITIES.reduce((s, p) => s + counts[p], 0);
  const arcs = useMemo(() => {
    const C = 2 * Math.PI * 40;
    const shown = PRIORITIES.filter((p) => counts[p]);
    const gap = shown.length > 1 ? 3 : 0;
    let at = 0;
    return shown.map((p) => {
      const len = (counts[p] / Math.max(1, total)) * C;
      const arc = { p, dash: `${Math.max(1, len - gap)} ${C}`, offset: -at };
      at += len;
      return arc;
    });
  }, [counts, total]);
  return (
    <div className="flex items-center gap-3">
      <div className="relative size-[92px] shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="40" fill="none" stroke="#17243A" strokeWidth="12" />
          {arcs.map((a) => (
            <circle
              key={a.p}
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke={PRIORITY[a.p].color}
              strokeWidth="12"
              strokeDasharray={a.dash}
              strokeDashoffset={a.offset}
              className="motion-safe:transition-[stroke-dasharray,stroke-dashoffset] motion-safe:duration-400"
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="text-xl leading-none font-bold tabular-nums">{total}</span>
          <span className="mt-1 text-[11px] text-ink2">open</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-0.5">
        {PRIORITIES.map((p) => (
          <li key={p}>
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(p)}
              className="flex h-7 w-full items-center gap-2 rounded-md px-1.5 text-left text-xs text-ink2 enabled:hover:bg-hover enabled:hover:text-ink disabled:cursor-default"
            >
              <span className="size-2 rounded-full" style={{ background: PRIORITY[p].color }} />
              {PRIORITY[p].name}
              <span className="ml-auto font-semibold text-ink tabular-nums">{counts[p]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One measure across named rows, longest bar full width. */
export function Bars({ rows, color = "#2F9BEA", unit = "" }: { rows: { label: string; value: number; note?: string }[]; color?: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <table className="w-full text-xs">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="group">
            <th scope="row" className="w-px py-1.5 pr-3 text-left font-normal whitespace-nowrap text-ink2 group-hover:text-ink">
              {r.label}
            </th>
            <td className="py-1.5">
              <div className="flex items-center gap-2">
                <div className="h-2.5 min-w-0 flex-1">
                  <div
                    className="h-full rounded-r-[4px] group-hover:brightness-125 motion-safe:transition-[width] motion-safe:duration-400"
                    style={{ width: `${Math.max(r.value ? 1.5 : 0, (r.value / max) * 100)}%`, background: color }}
                  />
                </div>
                <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                  {number(r.value)}
                  {unit}
                </span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
