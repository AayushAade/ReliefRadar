import { Anchor, HeartPulse, Info, Package, Ship } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { load } from "@/components/incident/assign";
import { Button, Chip, cx, Panel, PriorityBadge, Segmented, StatusText } from "@/components/ui";
import { headline, NEED, plural } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Team } from "@/lib/types";
import { useTitle } from "@/lib/use";

const icon = (t: Team) => (/medic/i.test(t.kind) ? HeartPulse : /boat|rescue/i.test(t.kind) ? Ship : /supply|food|relief/i.test(t.kind) ? Package : Anchor);

export default function Teams() {
  useTitle("Response Teams, ReliefRadar");
  const teams = useBoard((s) => s.teams);
  const incidents = useBoard((s) => s.incidents);
  const region = useBoard((s) => s.region);
  const [show, setShow] = useState<"all" | "free" | "busy">("all");
  const go = useNavigate();
  const rows = useMemo(
    () =>
      teams
        .filter((t) => (!region || t.state === region) && (show === "all" || (show === "busy") === t.incident_ids.length > 0))
        .sort((a, b) => b.incident_ids.length - a.incident_ids.length || a.state.localeCompare(b.state)),
    [teams, region, show],
  );
  const busy = teams.filter((t) => t.incident_ids.length).length;
  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-[650] tracking-[-0.02em]">Response Teams</h1>
          <p className="text-ink2">
            {plural(teams.length - busy, "team")} without an assignment, {busy} at work
          </p>
        </div>
        <Segmented
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            { value: "free", label: "No assignment" },
            { value: "busy", label: "At work" },
          ]}
        />
      </header>
      <p className="flex gap-2.5 rounded-card border border-[#1f4a6e] bg-[#0f2338] px-4 py-3 text-[#b8dcfb]">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        This is a demonstration roster. The names, bases and capacities are examples, not real units, and nobody is contacted when you assign one.
      </p>
      {rows.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 board:grid-cols-4">
          {rows.map((t) => {
            const Icon = icon(t);
            const jobs = incidents.filter((i) => i.team_id === t.id && t.incident_ids.includes(i.id));
            return (
              <li key={t.id} className="panel flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <span className={cx("grid size-10 shrink-0 place-items-center rounded-[10px]", jobs.length ? "bg-[#33260f] text-[#f9cf86]" : "bg-[#0d2f2a] text-[#8fecd0]")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="leading-snug font-semibold">{t.name}</h2>
                    <p className="text-xs text-ink2">{[...new Set([t.base, t.state])].join(", ")}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-ink2">
                  {t.kind}. Carries up to {t.capacity}.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {t.skills.map((s) => (
                    <Chip key={s}>{NEED[s]}</Chip>
                  ))}
                </div>
                <div className="mt-auto pt-3">
                  {jobs.length ? (
                    <ul className="space-y-1.5">
                      {jobs.map((i) => (
                        <li key={i.id}>
                          <button
                            type="button"
                            onClick={() => void go(`/dashboard/incidents?open=${i.id}`)}
                            className="press flex w-full items-center gap-2 rounded-lg border border-line bg-panel2 px-3 py-2 text-left hover:border-line2"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium">{headline(i)}</span>
                              <StatusText value={i.status} className="!text-[11px]" />
                            </span>
                            <PriorityBadge value={i.priority} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="border-t border-sep pt-3 text-xs text-[#6fe3bd]">{load(t)}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Panel className="p-10 text-center">
          <p className="font-medium">No teams here</p>
          <p className="mt-1 text-xs text-ink2">{region ? `No team on the roster is based in ${region}.` : "Change the filter to see the rest."}</p>
          {show !== "all" && (
            <Button size="sm" className="mt-3" onClick={() => setShow("all")}>
              Show all teams
            </Button>
          )}
        </Panel>
      )}
    </div>
  );
}
