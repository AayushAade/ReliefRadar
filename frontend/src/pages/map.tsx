import { ChevronRight, ListFilter, ShieldCheck } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { IncidentPanel } from "@/components/incident/panel";
import { cx, Dialog, Empty, PriorityBadge } from "@/components/ui";
import { headline, isOpen, NEED, people, place, plural, PRIORITIES, PRIORITY } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Priority } from "@/lib/types";
import { useIncidents, useMedia, useTitle } from "@/lib/use";

const ReliefMap = lazy(() => import("@/components/map/relief-map"));

export default function MapPage() {
  useTitle("Geographic View, ReliefRadar");
  const all = useIncidents();
  const teams = useBoard((s) => s.teams);
  const region = useBoard((s) => s.region);
  const setRegion = useBoard((s) => s.setRegion);
  const selected = useBoard((s) => s.selected);
  const select = useBoard((s) => s.select);
  const [off, setOff] = useState<Priority[]>([]);
  const [showTeams, setShowTeams] = useState(false);
  const [closed, setClosed] = useState(false);
  const wide = useMedia("(min-width: 1024px)");
  const incidents = all.filter((i) => !off.includes(i.priority) && (closed || isOpen(i)));
  const picked = incidents.find((i) => i.id === selected) ?? null;
  const lost = incidents.filter((i) => i.location.lat === null);

  const toggle = (on: boolean, name: string, change: () => void, color?: string) => (
    <button
      key={name}
      type="button"
      aria-pressed={on}
      onClick={change}
      className={cx(
        "press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium max-md:h-10",
        on ? "border-line2 bg-raised text-ink" : "border-line bg-panel/90 text-ink3 line-through",
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: on ? color : "#536176" }} />}
      {name}
    </button>
  );

  return (
    <div className="relative -mx-4 -mb-4 h-[calc(100dvh-60px)] overflow-hidden border-t border-sep max-lg:h-[calc(100dvh-122px)] max-md:-mb-24 max-md:h-[calc(100dvh-178px)] lg:-mx-5 lg:-mb-5">
      <h1 className="sr-only">Geographic View</h1>
      <Suspense fallback={<div className="skeleton h-full !rounded-none" />}>
        <ReliefMap
          relief
          incidents={incidents}
          teams={showTeams || picked ? teams : []}
          selected={picked?.id ?? null}
          onSelect={select}
          region={region}
          onRegion={setRegion}
          inset={{ left: wide ? 316 : 0, right: picked && wide ? 412 : 0, top: wide ? 0 : 52 }}
          className="absolute inset-0"
        />
      </Suspense>

      <div
        className={cx(
          "absolute z-[6] flex gap-1.5",
          wide
            ? cx("top-3 left-[328px] flex-wrap", picked ? "max-w-[calc(100%-880px)]" : "max-w-[calc(100%-480px)]")
            : "scroll inset-x-0 top-3 overflow-x-auto px-3 [&>button]:shrink-0",
        )}
        role="group"
        aria-label="Show on the map"
      >
        {PRIORITIES.map((p) => toggle(!off.includes(p), PRIORITY[p].name, () => setOff((v) => (v.includes(p) ? v.filter((x) => x !== p) : [...v, p])), PRIORITY[p].color))}
        {toggle(closed, "Closed", () => setClosed((v) => !v), "#2DD4A0")}
        {toggle(showTeams, "Teams", () => setShowTeams((v) => !v), "#6fe3bd")}
      </div>

      {wide && (
        <section aria-label="Incidents on the map" className="panel absolute top-3 bottom-3 left-3 z-[6] flex w-[304px] flex-col overflow-hidden">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-sep px-4">
            <ListFilter className="size-4 text-[#6cc0ff]" aria-hidden />
            <h2 className="font-semibold">{plural(incidents.length, "incident")}</h2>
            <span className="ml-auto text-xs text-ink2">{region || "All India"}</span>
          </header>
          {lost.length > 0 && (
            <p className="border-b border-sep bg-[#2b210f] px-4 py-2 text-xs text-[#f9cf86]">
              {plural(lost.length, "incident")} without a place. Open {lost.length === 1 ? "it" : "one"} to set where it is.
            </p>
          )}
          {incidents.length ? (
            <ul className="scroll min-h-0 flex-1">
              {[...lost, ...incidents.filter((i) => i.location.lat !== null)].map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    aria-current={i.id === picked?.id || undefined}
                    onClick={() => select(i.id === picked?.id ? null : i.id)}
                    className={cx(
                      "flex w-full items-center gap-2.5 border-b border-sep px-4 py-2.5 text-left hover:bg-hover/60",
                      i.id === picked?.id && "bg-[#172640] shadow-[inset_3px_0_0_#55b7ff]",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{place(i.location)}</span>
                      <span className="block truncate text-[11px] text-ink2">
                        {people(i)}, {(i.needs[0] ? NEED[i.needs[0]] : "help").toLowerCase()}, {i.id}
                      </span>
                    </span>
                    <PriorityBadge value={i.priority} />
                    <ChevronRight className="size-3.5 text-ink3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={ShieldCheck} title="No active incidents detected." />
          )}
        </section>
      )}
      {wide && picked && (
        <section aria-label="Selected incident" className="panel arrive absolute top-3 right-3 bottom-3 z-[7] w-[400px] overflow-hidden">
          <IncidentPanel key={picked.id} incident={picked} onClose={() => select(null)} />
        </section>
      )}
      {!wide && (
        <Dialog open={!!picked} onClose={() => select(null)} title={picked ? headline(picked) : ""} className="!w-[min(560px,calc(100vw-16px))]">
          {picked && (
            <div className="-mx-5 -mt-1 -mb-5 h-[min(74dvh,640px)]">
              <IncidentPanel key={picked.id} incident={picked} />
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
