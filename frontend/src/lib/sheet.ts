import { clock, DATASET, day, NEED, people, place, PRECISION, PRIORITY, STATUS } from "./format.ts";
import type { Dataset, Incident, Team } from "./types.ts";

const HEAD = [
  "Number",
  "Priority",
  "Score",
  "Status",
  "Needs",
  "People",
  "At higher risk",
  "Danger signs",
  "Place",
  "How exact is the place",
  "Latitude",
  "Longitude",
  "Landmark",
  "Summary",
  "Reports",
  "First report (IST)",
  "Last report (IST)",
  "Team (demonstration roster)",
  "Source",
];

/** One cell. Text that a spreadsheet would run as a formula is kept as text: part of it was written by strangers. */
function cell(value: string | number | null | undefined): string {
  if (typeof value === "number") return String(value);
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

/** The incident list as a spreadsheet file, one row each, in the order given. */
export function sheet(incidents: Incident[], teams: Team[], dataset: Dataset): string {
  const when = (t: number) => `${day(t)}, ${clock(t)}`;
  const rows = incidents.map((i) => [
    i.id,
    PRIORITY[i.priority].name,
    i.score,
    STATUS[i.status],
    i.needs.map((n) => NEED[n]).join(", "),
    people(i),
    i.vulnerable.join(", "),
    i.danger.join(", "),
    place(i.location),
    PRECISION[i.location.precision],
    i.location.lat,
    i.location.lon,
    i.landmark,
    i.summary,
    i.reports,
    when(i.created_at),
    when(i.updated_at),
    teams.find((t) => t.id === i.team_id)?.name ?? "None yet",
    DATASET[dataset].name,
  ]);
  // Excel reads Indian scripts correctly only when the file starts with this mark.
  return `\uFEFF${[HEAD, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function saveSheet(incidents: Incident[], teams: Team[], dataset: Dataset, now: number): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([sheet(incidents, teams, dataset)], { type: "text/csv;charset=utf-8" }));
  link.download = `reliefradar-${dataset === "live" ? "incidents" : DATASET[dataset].name}-${day(now)}-${clock(now)}`.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
