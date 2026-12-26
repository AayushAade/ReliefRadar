import assert from "node:assert/strict";
import { test } from "node:test";
import { ago, because, byUrgency, clock, headline, list, located, people, pieces, place, plural } from "../src/lib/format.ts";
import type { Incident, Location } from "../src/lib/types.ts";

const at = (l: Partial<Location>): Location =>
  ({ name: null, district: null, lat: null, lon: null, precision: "none", radius_km: null, state: null, also: 0, unsure: null, choices: 0, ...l }) as Location;
const incident = (x: Partial<Incident>) =>
  ({ id: "RR-1001", score: 10, created_at: 0, needs: [], people: null, families: null, area_report: false, location: at({}), ...x }) as Incident;

test("times are shown in Indian time, whatever the reader's own zone", () => {
  assert.equal(clock(Date.UTC(2018, 7, 16, 2, 26) / 1000), "07:56");
});

test("age is measured against the board's clock and never negative", () => {
  assert.equal(ago(100, 130), "just now");
  assert.equal(ago(0, 43 * 60), "43 min ago");
  assert.equal(ago(0, 3 * 3600), "3 h ago");
  assert.equal(ago(0, 86400), "1 day ago");
  assert.equal(ago(500, 100), "just now");
});

test("counts say what is known and admit what is not", () => {
  assert.equal(people({ people: 1, families: null, area_report: false }), "1 person");
  assert.equal(people({ people: 6, families: 2, area_report: false }), "6 people");
  assert.equal(people({ people: null, families: 1, area_report: false }), "1 family");
  assert.equal(people({ people: null, families: null, area_report: true }), "Area report");
  assert.equal(people({ people: null, families: null, area_report: false }), "Number not given");
  assert.equal(plural(1200, "message"), "1,200 messages");
});

test("a place is named as precisely as it is known", () => {
  assert.equal(place(at({ name: "Aluva", district: "Ernakulam", state: "Kerala", precision: "place" })), "Aluva, Ernakulam, Kerala");
  assert.equal(place(at({ name: "Wayanad", district: "Wayanad", state: "Kerala", precision: "district" })), "Wayanad district, Kerala");
  assert.equal(place(at({ name: "Vadodara", district: "Vadodara", state: "Gujarat", precision: "place" })), "Vadodara, Gujarat");
  assert.equal(place(at({ name: "Delhi", district: "Central Delhi", state: "Delhi", precision: "place" })), "Delhi, Central Delhi");
  assert.equal(place(at({ state: "Bihar" })), "Somewhere in Bihar");
  assert.equal(place(at({})), "Location unknown");
  assert.equal(headline(incident({})), "Help needed, place unknown");
  assert.equal(headline(incident({ needs: ["rescue"], location: at({ name: "Ranni", district: "Pathanamthitta" }) })), "Rescue needed in Ranni");
});

test("a name shared by many places is never shown as if it were known", () => {
  const l = at({ unsure: "Rampur", choices: 1013 });
  assert.equal(place(l), "Rampur, exact place not confirmed");
  assert.equal(located(l), "1,013 places in India are called Rampur. Ask which one");
  assert.equal(located(at({ unsure: "Rampur", choices: 3, state: "Bihar" })), "3 places in Bihar are called Rampur. Ask which one");
  assert.equal(headline(incident({ needs: ["rescue"], location: l })), "Rescue needed in Rampur, place unclear");
});

test("the queue puts urgency first, then the longest wait", () => {
  const rows = [incident({ id: "c", score: 50, created_at: 9 }), incident({ id: "b", score: 80, created_at: 5 }), incident({ id: "a", score: 80, created_at: 2 })];
  assert.deepEqual(
    rows.sort(byUrgency).map((r) => r.id),
    ["a", "b", "c"],
  );
});

test("highlights line up in Malayalam, Hindi and around emoji", () => {
  const text = "🆘 ആലുവയിൽ 8 പേർ";
  const chars = Array.from(text);
  const start = chars.indexOf("ആ");
  const end = chars.indexOf(" ", start);
  const out = pieces(text, [{ start, end, kind: "place" }]);
  assert.equal(out.map((p) => p.text).join(""), text);
  assert.deepEqual(
    out.find((p) => p.kind),
    { text: "ആലുവയിൽ", kind: "place" },
  );
});

test("overlapping or impossible highlights never lose or repeat text", () => {
  const text = "Family of 6 trapped";
  const out = pieces(text, [
    { start: 0, end: 11, kind: "people" },
    { start: 7, end: 19, kind: "danger" },
    { start: 12, end: 99, kind: "danger" },
    { start: 12, end: 19, kind: "danger" },
  ]);
  assert.equal(out.map((p) => p.text).join(""), text);
  assert.deepEqual(
    out.filter((p) => p.kind).map((p) => p.text),
    ["Family of 6", "trapped"],
  );
});

test("lists and reasons read as sentences and keep place names", () => {
  assert.equal(list([]), "");
  assert.equal(list(["Rescue", "Food", "Shelter"]), "Rescue, Food and Shelter");
  assert.equal(because(["Same place, Thiruvalla", "Same number of people, 7"]), "same place (Thiruvalla) and same number of people (7)");
});
