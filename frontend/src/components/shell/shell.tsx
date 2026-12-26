import { Activity, Bell, ChartNoAxesColumn, House, Map as MapIcon, MapPin, Settings, ShipWheel, TriangleAlert } from "lucide-react";
import { Suspense, useEffect, useId, useRef } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { ago, byUrgency, clock, DATASET, headline } from "@/lib/format";
import { useBoard } from "@/lib/store";
import { useNow } from "@/lib/use";
import { Button, cx, Empty, PriorityBadge, Toasts } from "../ui";
import { Mark } from "../ui/logo";
import { ReplayBar } from "./replay";

const NAV = [
  { to: "/dashboard", name: "Overview", short: "Overview", icon: House, end: true },
  { to: "/dashboard/live", name: "Live Intelligence", short: "Messages", icon: Activity },
  { to: "/dashboard/incidents", name: "Incidents", short: "Incidents", icon: TriangleAlert },
  { to: "/dashboard/map", name: "Geographic View", short: "Map", icon: MapIcon },
  { to: "/dashboard/teams", name: "Response Teams", short: "Teams", icon: ShipWheel },
  { to: "/dashboard/analytics", name: "Analytics", short: "Analytics", icon: ChartNoAxesColumn },
  { to: "/dashboard/settings", name: "Settings", short: "Settings", icon: Settings },
];

function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[196px] shrink-0 flex-col overflow-hidden border-r border-sep bg-side md:flex">
      <Link to="/" className="flex flex-col items-center gap-1.5 px-4 pt-6 pb-6 text-center">
        <Mark className="h-9 w-[72px]" />
        <span className="text-[19px] leading-none font-bold tracking-[-0.02em]">ReliefRadar</span>
        <span className="text-xs text-ink2">From Signals to Safety</span>
      </Link>
      <nav aria-label="Main" className="relative z-10 space-y-1 px-3">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cx(
                "press flex h-10 items-center gap-3 rounded-[10px] px-3 font-medium",
                isActive ? "bg-[#172640] text-ink shadow-[inset_3px_0_0_#55b7ff]" : "text-ink2 hover:bg-hover/70 hover:text-ink",
              )
            }
          >
            <n.icon className="size-[18px] shrink-0" aria-hidden />
            {n.name}
          </NavLink>
        ))}
      </nav>
      <div className="relative mt-auto h-[230px] shrink [@media(max-height:680px)]:hidden">
        <img src="/img/rescue-side.webp" alt="" width={588} height={720} className="absolute inset-0 size-full object-cover [mask-image:linear-gradient(transparent,#000_45%,#000_66%,rgb(0_0_0/0.18)_80%)]" />
        <p className="absolute inset-x-0 bottom-5 text-center text-xs leading-relaxed font-medium text-[#c4d8f2]">
          India,
          <br />
          stronger together
        </p>
      </div>
    </aside>
  );
}

function Connection() {
  const link = useBoard((s) => s.link);
  const dataset = useBoard((s) => s.replay.dataset);
  const lastSync = useBoard((s) => s.lastSync);
  const now = useNow();
  const live = dataset === "live";
  const text = link === "live" ? (live ? "Live" : "Replay") : link === "connecting" ? "Connecting" : "Reconnecting";
  return (
    <div
      role="status"
      title={link === "live" ? DATASET[dataset].note : `Last update ${lastSync ? ago(lastSync / 1000, now / 1000) : "not received yet"}`}
      className="flex h-9 shrink-0 items-center gap-2 rounded-full border border-line bg-panel px-3.5 text-xs font-semibold"
    >
      <span className={cx("size-2 rounded-full", link !== "live" ? "bg-warn motion-safe:animate-pulse" : live ? "bg-live shadow-[0_0_10px_#27dca0]" : "bg-info")} />
      <span className={link !== "live" ? "text-[#f7c66f]" : live ? "text-[#6fe9c2]" : "text-[#9ad2ff]"}>{text}</span>
      {live && link === "live" && <span className="font-medium text-ink2 tabular-nums">{clock(now / 1000)} IST</span>}
      {!live && link === "live" && <span className="font-medium text-ink2 max-xl:hidden">{DATASET[dataset].name}</span>}
    </div>
  );
}

/** Show one state. States that have incidents come first. */
function Region() {
  const region = useBoard((s) => s.region);
  const setRegion = useBoard((s) => s.setRegion);
  const states = useBoard((s) => s.meta?.states);
  const incidents = useBoard((s) => s.incidents);
  const here = [...new Set(incidents.flatMap((i) => i.location.state ?? []))].sort();
  const rest = (states ?? []).filter((s) => !here.includes(s));
  return (
    <label className="relative flex h-9 min-w-0 items-center">
      <span className="sr-only">State</span>
      <MapPin className="pointer-events-none absolute left-3 size-4 text-ink2" aria-hidden />
      <select
        value={region}
        onChange={(e) => setRegion(e.target.value)}
        className={cx(
          "h-9 max-w-[190px] min-w-0 rounded-full border bg-panel pr-3 pl-9 text-[13px] max-sm:pr-1 max-sm:pl-8 font-medium hover:border-line2",
          region ? "border-[#3d86cf] text-ink" : "border-line",
        )}
      >
        <option value="">All India</option>
        {here.length > 0 && (
          <optgroup label="With incidents">
            {here.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
        )}
        {rest.length > 0 && (
          <optgroup label={here.length ? "Other states" : "States"}>
            {rest.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
        )}
        {region && !here.includes(region) && !rest.includes(region) && <option>{region}</option>}
      </select>
    </label>
  );
}

/** Critical incidents nobody has reviewed yet. */
function Alerts() {
  const incidents = useBoard((s) => s.incidents);
  const now = useBoard((s) => s.replay.clock);
  const select = useBoard((s) => s.select);
  const go = useNavigate();
  const id = useId();
  const pop = useRef<HTMLDivElement>(null);
  const waiting = incidents.filter((i) => i.priority === "critical" && i.status === "pending_review").sort(byUrgency);
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={waiting.length ? `${waiting.length} critical incidents waiting for review` : "Alerts"}
        className="press relative grid size-9 place-items-center rounded-full border border-line bg-panel text-ink2 [anchor-name:--alerts] hover:text-ink max-md:size-11"
      >
        <Bell className="size-4" aria-hidden />
        {waiting.length > 0 && (
          <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#d92f3d] px-1 text-[11px] font-bold text-white tabular-nums">
            {waiting.length}
          </span>
        )}
      </button>
      <div ref={pop} id={id} popover="auto" className="menu fixed top-[60px] right-4 w-[min(340px,calc(100vw-32px))]">
        <p className="px-2.5 pt-1.5 pb-2 text-[13px] font-semibold">{waiting.length ? "Critical, waiting for review" : "Nothing critical is waiting"}</p>
        {!waiting.length && <p className="px-2.5 pb-2 text-xs text-ink2">New critical incidents appear here until someone reviews them.</p>}
        <ul className="scroll max-h-80">
          {waiting.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-hover"
                onClick={() => {
                  pop.current?.hidePopover();
                  select(i.id);
                  void go("/dashboard");
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{headline(i)}</span>
                  <span className="block text-[11px] text-ink2">
                    {i.id}, {ago(i.created_at, now)}
                  </span>
                </span>
                <PriorityBadge value={i.priority} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Topbar() {
  const operator = useBoard((s) => s.operator);
  const initials = operator
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-2.5 bg-bg/95 px-4 max-sm:gap-1.5 lg:px-5">
      <Link to="/" aria-label="ReliefRadar home" className="md:hidden">
        <Mark className="h-6 w-12 max-sm:w-10" />
      </Link>
      <Connection />
      <Region />
      <div className="mx-auto min-w-0 max-lg:hidden">
        <ReplayBar />
      </div>
      <div className="ml-auto flex items-center gap-2 lg:ml-0">
        <Alerts />
        <Link
          to="/dashboard/settings"
          title={`Signed as ${operator}. Change your name in Settings.`}
          aria-label={`Your name on this board: ${operator}. Open settings.`}
          className="press grid size-9 place-items-center rounded-full border border-line2 bg-[#1a3357] text-xs font-bold text-[#cfe6ff] max-md:size-11"
        >
          {initials}
        </Link>
      </div>
    </header>
  );
}

function MobileNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-side pb-[env(safe-area-inset-bottom)] md:hidden">
      {NAV.filter((n) => n.name !== "Response Teams" && n.name !== "Analytics").map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) => cx("flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium", isActive ? "text-[#7cc8ff]" : "text-ink2")}
        >
          <n.icon className="size-5" aria-hidden />
          {n.short}
        </NavLink>
      ))}
    </nav>
  );
}

function Interrupted() {
  const link = useBoard((s) => s.link);
  const last = useBoard((s) => s.lastSync);
  const now = useNow(5000);
  if (link !== "retrying") return null;
  return (
    <p role="alert" className="mx-4 mb-3 flex items-center gap-2 rounded-card border border-[#5d4719] bg-[#2b210f] px-4 py-2.5 text-[#f9cf86] lg:mx-5">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      Connection interrupted. Reconnecting. {last && `Last update ${ago(last / 1000, now / 1000)}.`} What you see may be out of date.
    </p>
  );
}

export default function Shell() {
  const phase = useBoard((s) => s.phase);
  const problem = useBoard((s) => s.problem);
  const start = useBoard((s) => s.start);
  const retry = useBoard((s) => s.retry);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(start, [start]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-control bg-[#1d6fc7] px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to the board
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <Interrupted />
        <main id="main" ref={main} tabIndex={-1} className="flex min-h-0 flex-1 flex-col px-4 pb-4 outline-none max-md:pb-24 lg:px-5 lg:pb-5">
          {phase === "failed" ? (
            <Empty icon={TriangleAlert} title="The board could not be loaded" className="min-h-[60vh]">
              <p>{problem}</p>
              <Button look="primary" className="mt-4" onClick={retry}>
                Try again
              </Button>
            </Empty>
          ) : phase === "starting" ? (
            <Starting />
          ) : (
            <Suspense fallback={<Starting />}>
              <div className="mb-3 lg:hidden">
                <ReplayBar />
              </div>
              <Outlet />
            </Suspense>
          )}
        </main>
      </div>
      <MobileNav />
      <Toasts />
    </div>
  );
}

function Starting() {
  return (
    <div role="status" aria-label="Loading the board" className="grid flex-1 grid-cols-2 gap-4 xl:grid-cols-4">
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="skeleton h-[84px]" />
      ))}
      <div className="skeleton col-span-2 min-h-[420px] xl:col-span-3" />
      <div className="skeleton col-span-2 min-h-[200px] xl:col-span-1" />
    </div>
  );
}
