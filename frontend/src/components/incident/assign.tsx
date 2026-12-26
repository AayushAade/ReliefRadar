import { Ship } from "lucide-react";
import { useEffect, useState } from "react";
import { headline, list, NEED, people, plural } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Incident, Team } from "@/lib/types";
import { Button, cx, Dialog } from "../ui";

const RAD = Math.PI / 180;
export function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const h = Math.sin(((bLat - aLat) * RAD) / 2) ** 2 + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(((bLon - aLon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const load = (t: Team) => (t.incident_ids.length ? `On ${plural(t.incident_ids.length, "incident")}` : "No open assignments");
export const away = (d: number | null) => (d === null ? "Distance unknown" : d < 1 ? "Based here" : `${Math.round(d)} km in a straight line`);

export function AssignDialog({ incident, team, open, onClose }: { incident: Incident; team?: string; open: boolean; onClose: () => void }) {
  const teams = useBoard((s) => s.teams);
  const operator = useBoard((s) => s.operator);
  const busy = useBoard((s) => s.busy);
  const assign = useBoard((s) => s.assign);
  const [pick, setPick] = useState("");
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPick(team ?? incident.team_id ?? incident.options[0]?.team_id ?? "");
    setAll(false);
    // Only when the dialog opens: later updates must not change the operator's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { lat, lon } = incident.location;
  const suggested = incident.options.map((o) => ({ team: teams.find((t) => t.id === o.team_id)!, reason: o.reason, distance: o.distance_km })).filter((r) => r.team);
  const others = teams
    .filter((t) => !suggested.some((s) => s.team.id === t.id))
    .map((t) => ({ team: t, reason: `Covers ${list(t.skills.map((s) => NEED[s].toLowerCase()))}`, distance: lat !== null && lon !== null ? km(lat, lon, t.lat, t.lon) : null }))
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  const rows = all ? [...suggested, ...others] : suggested;
  const chosen = teams.find((t) => t.id === pick);

  return (
    <Dialog open={open} onClose={onClose} title={incident.team_id ? `Change the team for ${incident.id}` : `Assign a team to ${incident.id}`}>
      <p className="text-ink2">
        {headline(incident)}. {people(incident)}.
      </p>
      <fieldset className="mt-4">
        <legend className="mb-2 text-xs text-ink2">Team</legend>
        <div className="scroll -mx-1 max-h-[300px] space-y-1.5 px-1">
          {rows.map(({ team: t, reason, distance }) => (
            <label
              key={t.id}
              className={cx(
                "flex cursor-pointer items-center gap-3 rounded-card border p-3 has-focus-visible:outline-2 has-focus-visible:outline-focus",
                pick === t.id ? "border-[#3d86cf] bg-[#142c49]" : "border-line bg-panel2 hover:border-line2",
              )}
            >
              <input type="radio" name="team" value={t.id} checked={pick === t.id} onChange={() => setPick(t.id)} className="size-4 shrink-0 accent-[#4ea8ff] outline-none" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t.name}</span>
                <span className="block text-xs text-ink2">{reason}</span>
              </span>
              <span className="shrink-0 text-right text-xs">
                <span className="block text-ink2">{away(distance)}</span>
                <span className={cx("block", t.incident_ids.length ? "text-[#f7c66f]" : "text-[#6fe3bd]")}>{load(t)}</span>
              </span>
            </label>
          ))}
        </div>
        {!all && (
          <Button size="sm" look="quiet" className="mt-2 -ml-2" onClick={() => setAll(true)}>
            Show all {teams.length} teams
          </Button>
        )}
      </fieldset>
      <p className="mt-4 rounded-card bg-panel2 p-3 text-xs text-ink2">
        This records the assignment as {operator} and marks the draft replies approved. It does not contact the team or the people who wrote in. The teams are a demonstration
        roster.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <Button size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="lg"
          look="act"
          icon={Ship}
          busy={busy === "assign"}
          disabled={!chosen || pick === incident.team_id}
          onClick={async () => (await assign(incident.id, pick)) && onClose()}
        >
          Approve &amp; Assign
        </Button>
      </div>
    </Dialog>
  );
}
