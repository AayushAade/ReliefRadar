import { ArrowDown, ArrowUp, Download, SearchX, ShieldCheck, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { IncidentPanel } from "@/components/incident/panel";
import { Button, cx, Dialog, Empty, Panel, PriorityBadge, Segmented, StatusText } from "@/components/ui";
import { ago, byUrgency, headline, isOpen, NEED, number, people, place, PRIORITIES, PRIORITY, STATUS } from "@/lib/format";
import { saveSheet } from "@/lib/sheet";
import { useBoard } from "@/lib/store";
import type { Incident, IncidentStatus, Priority } from "@/lib/types";
import { useIncidents, useMedia, useTitle } from "@/lib/use";

type Key = "score" | "place" | "people" | "reports" | "created_at" | "status";
const ORDER: IncidentStatus[] = ["pending_review", "assigned", "in_progress", "resolved", "dismissed"];

const compare: Record<Key, (a: Incident, b: Incident) => number> = {
  score: (a, b) => a.score - b.score,
  place: (a, b) => place(b.location).localeCompare(place(a.location)),
  people: (a, b) => (a.people ?? 0) - (b.people ?? 0),
  reports: (a, b) => a.reports - b.reports,
  created_at: (a, b) => a.created_at - b.created_at,
  status: (a, b) => ORDER.indexOf(b.status) - ORDER.indexOf(a.status),
};

export default function Incidents() {
  useTitle("Incidents, ReliefRadar");
  const incidents = useIncidents();
  const teams = useBoard((s) => s.teams);
  const now = useBoard((s) => s.replay.clock);
  const dataset = useBoard((s) => s.replay.dataset);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [view, setView] = useState<"open" | "closed" | "all">("open");
  const [sort, setSort] = useState<{ key: Key; down: boolean }>({ key: "score", down: true });
  const wide = useMedia("(min-width: 1180px)");
  const priority = (params.get("priority") ?? "") as Priority | "";
  const openId = params.get("open");
  const picked = incidents.find((i) => i.id === openId) ?? null;

  const set = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(changes))
          if (v) p.set(k, v);
          else p.delete(k);
        return p;
      },
      { replace: true },
    );

  const rows = useMemo(() => {
    const words = q.trim().toLowerCase();
    return incidents
      .filter(
        (i) =>
          (view === "all" || isOpen(i) === (view === "open") || i.id === openId) &&
          (!priority || i.priority === priority) &&
          (!words || [i.id, i.summary, place(i.location), ...i.needs.map((n) => NEED[n])].join(" ").toLowerCase().includes(words)),
      )
      .sort((a, b) => (sort.down ? -1 : 1) * compare[sort.key](a, b) || byUrgency(a, b));
  }, [incidents, q, view, priority, sort, openId]);

  const head = (key: Key, name: string, className?: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : undefined} className={cx("bg-panel p-0 text-left font-medium", className)}>
      <button
        type="button"
        className="flex h-10 w-full items-center gap-1 px-3 whitespace-nowrap hover:text-ink"
        onClick={() => setSort((s) => ({ key, down: s.key === key ? !s.down : key !== "place" }))}
      >
        {name}
        {sort.key === key && (sort.down ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />)}
      </button>
    </th>
  );
  const open = incidents.filter(isOpen).length;
  const side = !!picked && wide;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:h-[calc(100dvh-80px)] lg:flex-none">
      <header>
        <h1 className="text-2xl font-[650] tracking-[-0.02em]">Incidents</h1>
        <p className="text-ink2">
          {number(open)} open, {number(incidents.length - open)} closed
        </p>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1 max-md:basis-full md:max-w-[320px]">
          <span className="sr-only">Search incidents</span>
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-ink3 max-md:top-3.5" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search places, needs or numbers" className="field pl-9 max-md:h-11" />
        </label>
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "open", label: "Open" },
            { value: "closed", label: "Closed" },
            { value: "all", label: "All" },
          ]}
        />
        <label>
          <span className="sr-only">Priority</span>
          <select value={priority} onChange={(e) => set({ priority: e.target.value || null })} className="field w-auto pr-2 max-md:h-11">
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].name}
              </option>
            ))}
          </select>
        </label>
        <Button icon={Download} className="max-md:h-11 md:ml-auto" disabled={!rows.length} onClick={() => saveSheet(rows, teams, dataset, now)}>
          Download list
        </Button>
      </div>
      <div className={cx("grid min-h-0 flex-1 gap-3", side && "grid-cols-[minmax(0,1fr)_420px]")}>
        <Panel label="Incident list" className="overflow-hidden" bodyClass="scroll">
          {!rows.length ? (
            <Empty icon={incidents.length ? SearchX : ShieldCheck} title={incidents.length ? "No incidents match" : "No active incidents detected."} className="min-h-60">
              {incidents.length > 0 && (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setQ("");
                    setView("all");
                    set({ priority: null });
                  }}
                >
                  Clear search and filters
                </Button>
              )}
            </Empty>
          ) : (
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">Incidents. Column headings sort the list.</caption>
              <thead className="sticky top-0 z-10 text-xs text-ink2 max-md:hidden">
                <tr className="[&>th]:border-b [&>th]:border-line">
                  {head("score", "Priority", "w-[150px]")}
                  {head("place", "Incident")}
                  {head("people", "People", "w-[130px]")}
                  {head("reports", "Reports", side ? "hidden" : "w-[90px] max-xl:hidden")}
                  {head("created_at", "First report", side ? "hidden" : "w-[110px]")}
                  {head("status", "Status", "w-[130px]")}
                  {!side && (
                    <th scope="col" className="w-[190px] bg-panel px-3 text-left font-medium max-xl:hidden">
                      Team
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr
                    key={i.id}
                    aria-selected={i.id === openId}
                    className={cx(
                      "relative cursor-pointer hover:bg-hover/60 [&>td]:border-b [&>td]:border-sep [&>td]:px-3 [&>td]:py-2.5 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:border-b max-md:border-sep max-md:p-3 max-md:[&>td]:border-0 max-md:[&>td]:p-0",
                      i.id === openId && "bg-[#172640]",
                      !isOpen(i) && "text-ink2",
                    )}
                    onClick={() => set({ open: i.id })}
                  >
                    <td className="max-md:order-2">
                      <span className="flex items-center gap-2">
                        <PriorityBadge value={i.priority} />
                        <span className="text-xs text-ink2 tabular-nums">{i.score}</span>
                      </span>
                    </td>
                    <td className="max-md:order-1 max-md:mb-1.5 max-md:w-full">
                      <button type="button" className="text-left font-medium after:absolute after:inset-0" onClick={() => set({ open: i.id })}>
                        {headline(i)}
                      </button>
                      <span className="block text-xs text-ink2">
                        {i.id}
                        {i.location.state && `, ${i.location.state}`}
                      </span>
                    </td>
                    <td className="max-md:order-3 max-md:text-xs">{people(i)}</td>
                    <td className={cx("tabular-nums max-xl:hidden", side && "hidden")}>{i.reports}</td>
                    <td className={cx("text-ink2 max-md:order-4 max-md:text-xs", side && "hidden")}>{ago(i.created_at, now)}</td>
                    <td className="max-md:order-5">
                      <StatusText value={i.status} />
                    </td>
                    {!side && <td className="text-ink2 max-xl:hidden">{teams.find((t) => t.id === i.team_id)?.name ?? "None yet"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        {picked && wide && (
          <section aria-label="Incident details" className="panel min-h-0 overflow-hidden">
            <IncidentPanel key={picked.id} full incident={picked} onClose={() => set({ open: null })} />
          </section>
        )}
      </div>
      {!wide && (
        <Dialog
          open={!!picked}
          onClose={() => set({ open: null })}
          title={picked ? `${picked.id}, ${STATUS[picked.status].toLowerCase()}` : ""}
          className="!w-[min(560px,calc(100vw-16px))]"
        >
          {picked && (
            <div className="-mx-5 -mt-1 -mb-5 h-[min(76dvh,680px)]">
              <IncidentPanel key={picked.id} full incident={picked} />
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
