import assert from "node:assert/strict";
import { test } from "node:test";
import { sheet } from "../src/lib/sheet.ts";
import type { Incident, Team } from "../src/lib/types.ts";

const place = { name: "Aluva", district: "Ernakulam", state: "Kerala", lat: 10.1076, lon: 76.3516, precision: "place", unsure: null };
const incident = (x: object) =>
  ({
    id: "RR-1001",
    priority: "critical",
    score: 88,
    status: "assigned",
    needs: ["rescue", "water"],
    people: 6,
    families: null,
    area_report: false,
    vulnerable: ["Children"],
    danger: ["Water rising"],
    location: place,
    landmark: "St Thomas church",
    summary: "6 people on a roof.",
    reports: 3,
    created_at: Date.UTC(2026, 7, 14, 1, 30) / 1000,
    updated_at: Date.UTC(2026, 7, 14, 2, 0) / 1000,
    team_id: "t1",
    ...x,
  }) as unknown as Incident;
const teams = [{ id: "t1", name: "Boat Team 1" }] as Team[];

test("one row for each incident, in the order given, labelled with where the messages came from", () => {
  const [head, a, b, end] = sheet([incident({}), incident({ id: "RR-1002", team_id: null })], teams, "test").split("\r\n");
  assert.ok(head!.startsWith('\uFEFF"Number"'), "Excel needs the mark to read Indian scripts");
  assert.ok(a!.startsWith('"RR-1001","Critical",88,"Assigned","Rescue, Drinking water","6 people"'));
  assert.ok(a!.includes("10.1076,76.3516") && a!.includes('"14 Aug 2026, 07:00"') && a!.includes('"Boat Team 1","Test messages"'));
  assert.ok(b!.startsWith('"RR-1002"') && b!.includes('"None yet"'));
  assert.equal(end, "");
});

test("quotes, commas and line breaks stay inside their cell", () => {
  const row = sheet([incident({ summary: 'Says "help",\nnear the bridge' })], teams, "live").split("\r\n")[1]!;
  assert.ok(row.includes('"Says ""help"", near the bridge"'));
});

test("text from a stranger is never run as a formula", () => {
  for (const bad of ['=HYPERLINK("http://x","y")', "+1", "-1", "@SUM(1)", "\t=1+1"]) {
    const row = sheet([incident({ summary: bad, landmark: bad })], teams, "live").split("\r\n")[1]!;
    assert.ok(!/(^|,)"[=+\-@]/.test(row), row);
  }
});

test("an incident without a place leaves its coordinates empty", () => {
  const row = sheet(
    [incident({ location: { ...place, name: null, district: null, state: null, lat: null, lon: null, precision: "none", unsure: "Rampur" } })],
    teams,
    "live",
  ).split("\r\n")[1]!;
  assert.ok(row.includes('"Rampur, exact place not confirmed","No place found in the message","",""'));
});
