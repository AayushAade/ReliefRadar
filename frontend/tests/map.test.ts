import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cluster } from "../src/lib/cluster.ts";
import { between, PINS, STEPS } from "../src/landing/journey.ts";

test("close pins are grouped, far ones are not, and none goes missing", () => {
  const out = cluster(
    [
      { id: "a", x: 0, y: 0, weight: 9 },
      { id: "b", x: 5, y: 0, weight: 5 },
      { id: "c", x: 90, y: 0, weight: 7 },
    ],
    20,
  );
  assert.deepEqual(
    out.map((g) => g.ids.sort()),
    [["a", "b"], ["c"]],
  );
  assert.equal(out.flatMap((g) => g.ids).length, 3);
});

test("the open incident always keeps its own pin", () => {
  const out = cluster(
    [
      { id: "a", x: 0, y: 0, weight: 9 },
      { id: "b", x: 1, y: 0, weight: 5 },
      { id: "c", x: 2, y: 0, weight: 4 },
    ],
    20,
    "b",
  );
  assert.deepEqual(out.find((g) => g.ids.includes("b"))!.ids, ["b"]);
  assert.equal(out.length, 2);
});

test("the camera starts and ends exactly on its steps and never jumps", () => {
  const steps = Object.values(STEPS);
  assert.deepEqual(between(-1, steps), between(0, steps));
  assert.deepEqual(between(0, steps).eye, steps[0]!.eye);
  assert.deepEqual(between(99, steps).eye, steps.at(-1)!.eye);
  for (let p = 0; p < steps.length - 1; p += 0.01) {
    const a = between(p, steps).eye;
    const b = between(p + 0.01, steps).eye;
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.12, `jump at ${p.toFixed(2)}`);
  }
});

type Ring = [number, number][];
const india: Ring[] = JSON.parse(readFileSync(new URL("../public/geo/india.geojson", import.meta.url), "utf8")).geometries.flatMap(
  (g: { type: string; coordinates: Ring[] | Ring[][] }) => (g.type === "MultiPolygon" ? (g.coordinates as Ring[][]).map((p) => p[0]!) : [(g.coordinates as Ring[])[0]!]),
);
/** Count how often a line running east from the point crosses the border. */
const inIndia = ([x, y]: [number, number]) =>
  india.some((ring) =>
    ring.reduce((odd, [x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length]!;
      return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd;
    }, false),
  );

test("every pin and team base on the model is inside India's border", () => {
  for (const p of PINS) {
    assert.ok(inIndia([p.lon, p.lat]), p.name);
    assert.ok(inIndia(p.from), `team for ${p.name}`);
  }
  for (const [name, at] of Object.entries({ Lahore: [74.34, 31.55], Kathmandu: [85.32, 27.71], Dhaka: [90.41, 23.81], Colombo: [79.86, 6.93] }))
    assert.ok(!inIndia(at as [number, number]), name);
});

test("the pins cover the country, not one corner of it", () => {
  const states = JSON.parse(readFileSync(new URL("../public/geo/states.geojson", import.meta.url), "utf8")).features;
  assert.equal(states.length, 36);
  assert.ok(Math.max(...PINS.map((p) => p.lat)) - Math.min(...PINS.map((p) => p.lat)) > 20);
  assert.ok(Math.max(...PINS.map((p) => p.lon)) - Math.min(...PINS.map((p) => p.lon)) > 18);
});
