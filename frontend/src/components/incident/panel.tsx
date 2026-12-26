import { ChevronDown, Clock, ExternalLink, LocateFixed, MapPin, Pencil, Ship, ShieldCheck, Split, Undo2, Users, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ago, because, clock, headline, isOpen, located, NEED, people, place, plural } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Incident, Message } from "@/lib/types";
import { MessageText } from "../feed/message";
import { Button, Chip, cx, Dialog, IconButton, LanguageTag, PriorityBadge, StatusText } from "../ui";
import { AssignDialog, away, load } from "./assign";
import { Drafts } from "./drafts";
import { PlaceSearch } from "./place-search";

function Fold({ title, side, children, open: start }: { title: string; side?: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details className="group" open={start}>
      <summary className="flex h-9 list-none items-center gap-2 rounded-md text-[13px] font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <span className="ml-auto text-xs font-normal text-ink2 tabular-nums">{side}</span>
        <ChevronDown className="size-4 text-ink3 group-open:rotate-180 motion-safe:transition-transform" aria-hidden />
      </summary>
      <div className="pt-1 pb-2">{children}</div>
    </details>
  );
}

function Report({ message, now, action }: { message: Message; now: number; action?: ReactNode }) {
  return (
    <li className="flex gap-3 py-2.5">
      <LanguageTag value={message.language} />
      <div className="min-w-0 flex-1">
        <MessageText message={message} className="text-[13px]" />
        <p className="mt-1 text-[11px] text-ink3">
          {clock(message.at)}, {ago(message.at, now)}
          {message.match_reasons.length > 0 && <>. Joined because: {because(message.match_reasons)}</>}
        </p>
      </div>
      {action}
    </li>
  );
}

export function IncidentPanel({ incident, onClose, full }: { incident: Incident; onClose?: () => void; full?: boolean }) {
  const messages = useBoard((s) => s.messages);
  const teams = useBoard((s) => s.teams);
  const now = useBoard((s) => s.replay.clock);
  const busy = useBoard((s) => s.busy);
  const setStatus = useBoard((s) => s.setStatus);
  const setPlace = useBoard((s) => s.setPlace);
  const split = useBoard((s) => s.split);
  const select = useBoard((s) => s.select);
  const [assigning, setAssigning] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [closing, setClosing] = useState<"resolved" | "dismissed" | null>(null);
  const [all, setAll] = useState(!!full);
  useEffect(() => {
    setAll(!!full);
    setAssigning(false);
    setPlacing(false);
    setClosing(null);
  }, [incident.id, full]);

  const reports = incident.message_ids.map((id) => messages.find((m) => m.id === id)).filter((m): m is Message => !!m);
  const shown = all ? reports : reports.slice(0, 1);
  const team = teams.find((t) => t.id === (incident.team_id ?? incident.options[0]?.team_id));
  const option = incident.options.find((o) => o.team_id === team?.id);
  const open = isOpen(incident);
  const pin = () => select(incident.id);

  return (
    <article aria-label={`Incident ${incident.id}`} className="flex h-full min-h-0 flex-col" onPointerDownCapture={pin}>
      <header className="shrink-0 px-4 pt-3.5 pb-3">
        <div className="flex h-8 items-center gap-2.5">
          <PriorityBadge value={incident.priority} />
          <StatusText value={incident.status} />
          <span className="ml-auto font-semibold tabular-nums">{incident.id}</span>
          {!full && (
            <Link
              to={`/dashboard/incidents?open=${incident.id}`}
              aria-label={`Open ${incident.id} in the incident list`}
              title="Open in the incident list"
              className="press grid size-8 place-items-center rounded-control text-ink2 hover:bg-hover hover:text-ink max-md:size-11"
            >
              <ExternalLink className="size-4" aria-hidden />
            </Link>
          )}
          {onClose && <IconButton label="Close" icon={X} className="-mr-1.5 max-md:size-11" onClick={onClose} />}
        </div>
        <h2 className="mt-1.5 text-[17px] leading-snug font-[650] tracking-[-0.01em]">{headline(incident)}</h2>
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink2">
          <div className="flex items-center gap-1.5">
            <dt>
              <MapPin className="size-3.5" aria-label="Place" />
            </dt>
            <dd title={located(incident.location)}>{place(incident.location)}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>
              <Users className="size-3.5" aria-label="People" />
            </dt>
            <dd>{people(incident)}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>
              <Clock className="size-3.5" aria-label="First reported" />
            </dt>
            <dd>{ago(incident.created_at, now)}</dd>
          </div>
        </dl>
      </header>

      <div className="scroll min-h-0 flex-1 space-y-3.5 border-t border-sep px-4 py-3">
        {incident.says_safe && open && (
          <div className="flex gap-2.5 rounded-card border border-[#1d5447] bg-[#0e3029] p-3 text-xs text-[#b5f0dc]">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            <p>One report says people here are now safe. Confirm with them before you close this incident.</p>
          </div>
        )}
        <p className="text-[13px]">{incident.summary}</p>
        {full && (
          <div className="flex flex-wrap gap-1.5">
            {incident.needs.map((n) => (
              <Chip key={n} tone="info">
                {NEED[n]}
              </Chip>
            ))}
            {[...incident.danger, ...incident.vulnerable].map((d) => (
              <Chip key={d} tone="warn">
                {d}
              </Chip>
            ))}
          </div>
        )}

        <section aria-label="Location">
          <div className="flex items-center gap-2 text-xs text-ink2">
            <LocateFixed className="size-3.5 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1">
              {located(incident.location)}
              {incident.location.radius_km && !incident.location.set_by_operator
                ? `. Search within about ${incident.location.radius_km < 1 ? "1" : Math.round(incident.location.radius_km)} km`
                : ""}
            </p>
            {open && (
              <Button size="sm" look={incident.location.lat === null ? "primary" : "quiet"} icon={Pencil} className="-mr-2" onClick={() => setPlacing(true)}>
                {incident.location.lat === null ? "Set place" : "Correct"}
              </Button>
            )}
          </div>
        </section>

        <section aria-label="Reports">
          <div className="flex h-7 items-center">
            <h3 className="text-[13px] font-semibold">{plural(incident.reports, "report")}</h3>
            {reports.length > 1 && !full && (
              <Button size="sm" look="quiet" className="-mr-2 ml-auto" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? "Show one" : "View all"}
              </Button>
            )}
          </div>
          <ul className="divide-y divide-sep rounded-card border border-line bg-panel2 px-3">
            {shown.map((m) => (
              <Report
                key={m.id}
                message={m}
                now={now}
                action={
                  all && reports.length > 1 && open ? (
                    <IconButton
                      label="This is a different emergency: move it to its own incident"
                      icon={Split}
                      className="size-7 max-md:size-11"
                      disabled={!!busy}
                      onClick={() => split(incident.id, m.id)}
                    />
                  ) : undefined
                }
              />
            ))}
          </ul>
        </section>

        <section aria-label="Team">
          <h3 className="mb-2 text-[13px] font-semibold">{incident.team_id ? "Assigned team" : "Suggested team"}</h3>
          {team ? (
            <div className="flex items-center gap-3 rounded-card border border-line bg-panel2 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-icon bg-[#0d2f2a] text-[#8fecd0]">
                <Ship className="size-[18px]" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{team.name}</p>
                <p className="truncate text-xs text-ink2">{option ? `${option.reason}, ${away(option.distance_km).toLowerCase()}` : team.kind}</p>
              </div>
              {open && (
                <Button size="sm" onClick={() => setAssigning(true)}>
                  Change
                </Button>
              )}
            </div>
          ) : (
            <p className="rounded-card border border-line bg-panel2 p-3 text-xs text-ink2">
              {incident.options.length ? "No team fits this incident yet." : "Set the place first, then teams can be ranked by distance."}
            </p>
          )}
          {team && <p className="mt-1.5 text-xs text-ink3">{load(team)}. Demonstration roster, not a real unit.</p>}
        </section>

        <Drafts incident={incident} />

        <div className="border-t border-sep pt-1">
          <Fold title={`Why ${incident.priority}`} side={`${incident.score} of 100`} open={full}>
            <table className="w-full text-xs">
              <tbody>
                {incident.breakdown.map((b) => (
                  <tr key={b.key}>
                    <th scope="row" className="py-1 pr-3 text-left align-top font-normal">
                      <span className="block text-ink">{b.label}</span>
                      <span className="block text-ink3">{b.detail}</span>
                    </th>
                    <td className="w-28 py-1 align-top">
                      <span className="mb-1 block text-right text-ink2 tabular-nums">
                        {b.points} of {b.max}
                      </span>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-raised">
                        <span className="block h-full rounded-full bg-[#4ea8ff]" style={{ width: `${(b.points / b.max) * 100}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Fold>
          <Fold title="History" side={plural(incident.activity.length, "entry", "entries")} open={full}>
            <ol className="space-y-2.5 text-xs">
              {[...incident.activity].reverse().map((a, n) => (
                <li key={n} className="grid grid-cols-[44px_1fr] gap-2">
                  <time className="text-ink3 tabular-nums">{clock(a.at)}</time>
                  <p>
                    {a.text} <span className="text-ink3">by {a.actor}</span>
                  </p>
                </li>
              ))}
            </ol>
          </Fold>
        </div>
      </div>

      <footer className="flex shrink-0 gap-2 border-t border-sep p-3">
        {incident.status === "pending_review" && (
          <>
            <Button size="lg" onClick={() => setClosing("dismissed")}>
              Dismiss
            </Button>
            <Button size="lg" look="act" icon={Ship} className="flex-1" onClick={() => setAssigning(true)}>
              Approve &amp; Assign
            </Button>
          </>
        )}
        {incident.status === "assigned" && (
          <>
            <Button size="lg" onClick={() => setClosing("resolved")}>
              Mark resolved
            </Button>
            <Button size="lg" look="primary" className="flex-1" busy={busy === "status"} onClick={() => setStatus(incident.id, "in_progress")}>
              Team is on the way
            </Button>
          </>
        )}
        {incident.status === "in_progress" && (
          <Button size="lg" look="primary" className="flex-1" icon={ShieldCheck} onClick={() => setClosing("resolved")}>
            Mark resolved
          </Button>
        )}
        {!open && (
          <Button size="lg" icon={Undo2} className="flex-1" busy={busy === "status"} onClick={() => setStatus(incident.id, "pending_review")}>
            Reopen
          </Button>
        )}
      </footer>

      <AssignDialog incident={incident} open={assigning} onClose={() => setAssigning(false)} />
      <Dialog open={placing} onClose={() => setPlacing(false)} title={`Set the place for ${incident.id}`}>
        <PlaceSearch
          busy={!!busy}
          start={incident.location.unsure ? [incident.location.unsure, incident.location.state].filter(Boolean).join(", ") : ""}
          onPick={async (p) => (await setPlace(incident.id, p)) && setPlacing(false)}
        />
      </Dialog>
      <Dialog open={!!closing} onClose={() => setClosing(null)} title={closing === "resolved" ? `Mark ${incident.id} resolved?` : `Dismiss ${incident.id}?`}>
        <p className="text-ink2">
          {closing === "resolved"
            ? "Do this once someone has confirmed that the people are safe. The incident leaves the queue and its team is freed. You can reopen it."
            : "Use this for false alarms and messages that are not a call for help. The incident leaves the queue. You can reopen it."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button size="lg" autoFocus onClick={() => setClosing(null)}>
            Cancel
          </Button>
          <Button
            size="lg"
            look={closing === "resolved" ? "primary" : "danger"}
            busy={busy === "status"}
            onClick={async () => closing && (await setStatus(incident.id, closing)) && setClosing(null)}
          >
            {closing === "resolved" ? "Mark resolved" : "Dismiss"}
          </Button>
        </div>
      </Dialog>
    </article>
  );
}

export const panelShape = cx("panel overflow-hidden");
