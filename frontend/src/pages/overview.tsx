import { Activity, ChartNoAxesCombined, CircleCheck, Flame, Inbox, Layers, MessageSquareText, ShieldCheck, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { PriorityRing, Sparkline, Trend } from "@/components/charts";
import { FeedRow } from "@/components/feed/message";
import { IncidentPanel } from "@/components/incident/panel";
import { Count, cx, Empty, Panel, PriorityBadge, Segmented, StatusText } from "@/components/ui";
import { ago, isOpen, NEED, number, people, place, PRIORITIES } from "@/lib/format";
import { buckets, trends } from "@/lib/history";
import { useBoard } from "@/lib/store";
import type { Incident, Priority } from "@/lib/types";
import { useIncidents, useMessages, useQueue, useTitle } from "@/lib/use";

const ReliefMap = lazy(() => import("@/components/map/relief-map"));

function Figure({
  icon: Icon,
  tone,
  value,
  label,
  note,
  series,
  color,
}: {
  icon: LucideIcon;
  tone: string;
  value: number;
  label: string;
  note?: string;
  series: number[];
  color: string;
}) {
  return (
    <div className="panel relative flex h-[84px] min-w-0 items-center gap-3 overflow-hidden !rounded-[14px] px-4 max-sm:gap-2.5 max-sm:px-3">
      <span className={cx("grid size-10 shrink-0 place-items-center rounded-[10px]", tone)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="relative z-10 min-w-0">
        <p className="text-[28px] leading-none font-bold tracking-[-0.02em]">
          <Count value={value} />
        </p>
        <p className="mt-1.5 text-xs text-ink2 max-sm:text-[11px] max-sm:leading-tight sm:truncate" title={note}>
          {label}
        </p>
      </div>
      <Sparkline
        values={series}
        color={color}
        className="absolute right-0 bottom-0 h-11 w-[19%] opacity-80 2xl:w-[27%] [mask-image:linear-gradient(90deg,transparent,#000_40%)] max-sm:hidden"
      />
    </div>
  );
}

function Figures() {
  const stats = useBoard((s) => s.stats);
  const messages = useBoard((s) => s.messages);
  const incidents = useBoard((s) => s.incidents);
  const { start, clock, dataset } = useBoard((s) => s.replay);
  const t = useMemo(() => trends(messages, incidents, dataset === "live" ? (messages[0]?.at ?? clock - 3600) : start, clock), [messages, incidents, start, clock, dataset]);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
      <Figure
        icon={MessageSquareText}
        tone="bg-[#0f2f50] text-[#6cc0ff]"
        value={stats.total}
        label="Messages processed"
        note={`${number(stats.filtered)} filtered out, ${number(stats.duplicates)} repeated`}
        series={t.messages}
        color="#4EA8FF"
      />
      <Figure
        icon={TriangleAlert}
        tone="bg-[#3a1620] text-[#ff7f88]"
        value={stats.active}
        label="Active incidents"
        note={`${number(stats.critical)} critical`}
        series={t.active}
        color="#FF5964"
      />
      <Figure
        icon={Users}
        tone="bg-[#2a2352] text-[#b9a5ff]"
        value={stats.people}
        label="People in need (estimate)"
        note={`Added up from the counts people gave. ${number(stats.people_unknown)} open incidents give no number.`}
        series={t.people}
        color="#9C86FF"
      />
      <Figure
        icon={CircleCheck}
        tone="bg-[#0e3029] text-[#5fe0b8]"
        value={stats.resolved}
        label="Resolved"
        note="Closed by an operator on this board"
        series={t.resolved}
        color="#2DD4A0"
      />
    </div>
  );
}

function QueueRow({ incident, rank, active, onPick, now }: { incident: Incident; rank: number; active: boolean; onPick: () => void; now: number }) {
  return (
    <li>
      <button
        type="button"
        aria-current={active || undefined}
        onClick={onPick}
        className={cx("flex h-14 w-full items-center gap-3 border-b border-sep px-4 text-left hover:bg-hover/60", active && "bg-[#172640] shadow-[inset_3px_0_0_#55b7ff]")}
      >
        <span className="w-4 shrink-0 text-center text-xs font-semibold text-ink3 tabular-nums">{rank}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{place(incident.location)}</span>
          <span className="block truncate text-[11px] text-ink2">
            {people(incident)}, {incident.needs[0] ? NEED[incident.needs[0]].toLowerCase() : "help"}, {ago(incident.created_at, now)}
          </span>
        </span>
        {incident.status !== "pending_review" && <StatusText value={incident.status} className="max-2xl:hidden" />}
        <PriorityBadge value={incident.priority} />
      </button>
    </li>
  );
}

const WINDOWS = { "1h": 3600, "6h": 21600, "12h": 43200, "24h": 86400 };

function Situation({ incidents }: { incidents: Incident[] }) {
  const messages = useMessages();
  const now = useBoard((s) => s.replay.clock);
  const go = useNavigate();
  const [span, setSpan] = useState<keyof typeof WINDOWS>("1h");
  const data = useMemo(() => buckets(messages, now - WINDOWS[span], now, 18), [messages, now, span]);
  const counts = useMemo(
    () => Object.fromEntries(PRIORITIES.map((p) => [p, incidents.filter((i) => i.priority === p && isOpen(i)).length])) as Record<Priority, number>,
    [incidents],
  );
  return (
    <Panel
      title="Situation Overview"
      icon={ChartNoAxesCombined}
      className="h-full"
      bodyClass="grid items-center gap-5 px-4 pb-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(196px,1fr)]"
      action={<Segmented label="Period" value={span} onChange={setSpan} options={Object.keys(WINDOWS).map((k) => ({ value: k as keyof typeof WINDOWS, label: k }))} />}
    >
      <Trend data={data} height={132} />
      <PriorityRing counts={counts} onPick={(p) => void go(`/dashboard/incidents?priority=${p}`)} />
    </Panel>
  );
}

const viewAll = "press inline-flex h-8 items-center rounded-control px-2.5 text-xs font-medium text-[#8ccbff] hover:bg-hover";

export default function Overview() {
  useTitle("Overview, ReliefRadar");
  const incidents = useIncidents();
  const queue = useQueue();
  const messages = useMessages();
  const selected = useBoard((s) => s.selected);
  const select = useBoard((s) => s.select);
  const region = useBoard((s) => s.region);
  const setRegion = useBoard((s) => s.setRegion);
  const now = useBoard((s) => s.replay.clock);
  const go = useNavigate();
  const shown = incidents.find((i) => i.id === selected) ?? queue[0] ?? null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:gap-4">
      <h1 className="sr-only">Overview</h1>
      <Figures />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(350px,33%)] xl:gap-4 2xl:grid-cols-[minmax(0,1fr)_440px]">
        <Panel
          title={region ? `${region} relief map` : "India relief map"}
          icon={Layers}
          className="board-top overflow-hidden"
          bodyClass="relative"
          action={
            <Link to="/dashboard/map" className={viewAll}>
              Open full map
            </Link>
          }
        >
          <Suspense fallback={<div className="skeleton h-full !rounded-none" />}>
            <ReliefMap incidents={incidents} selected={shown?.id ?? null} follow={!!selected} onSelect={select} region={region} onRegion={setRegion} className="absolute inset-0" />
          </Suspense>
        </Panel>
        <section aria-label="Selected incident" className="panel board-top overflow-hidden max-lg:!h-auto max-lg:max-h-[80dvh]">
          {shown ? (
            <IncidentPanel key={shown.id} incident={shown} />
          ) : (
            <Empty icon={ShieldCheck} title="No active incidents detected.">
              When a message asks for help, the most urgent incident opens here.
            </Empty>
          )}
        </section>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2 xl:gap-4 board:grid-cols-[1fr_1fr_1.35fr]">
        <Panel
          title="Live Feed"
          icon={Activity}
          className="h-[248px] overflow-hidden"
          bodyClass="scroll"
          action={
            <Link to="/dashboard/live" className={viewAll}>
              View all
            </Link>
          }
        >
          {messages.length ? (
            <ul>
              {messages.slice(0, 12).map((m) => (
                <li key={m.id} className="arrive h-14">
                  <FeedRow message={m} now={now} onOpen={() => void go(`/dashboard/live?message=${m.id}`)} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={Inbox} title="No incoming messages yet.">
              Press play above, or add a message in Live Intelligence.
            </Empty>
          )}
        </Panel>
        <Panel
          title="Priority Queue"
          icon={Flame}
          className="h-[248px] overflow-hidden"
          bodyClass="scroll"
          action={
            <Link to="/dashboard/incidents" className={viewAll}>
              View all
            </Link>
          }
        >
          {queue.length ? (
            <ol>
              {queue.slice(0, 12).map((i, n) => (
                <QueueRow key={i.id} incident={i} rank={n + 1} now={now} active={i.id === shown?.id} onPick={() => select(i.id)} />
              ))}
            </ol>
          ) : (
            <Empty icon={ShieldCheck} title="No active incidents detected." />
          )}
        </Panel>
        <div className="lg:col-span-2 board:col-span-1">
          <Situation incidents={incidents} />
        </div>
      </div>
    </div>
  );
}
