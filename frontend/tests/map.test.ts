import assert from "node:assert/strict";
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
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.09, `jump at ${p.toFixed(2)}`);
  }
});

test("every pin on the model is inside Kerala's box", () => {
  for (const p of PINS) assert.ok(p.lon > 74.8 && p.lon < 77.5 && p.lat > 8.2 && p.lat < 12.9, p.name);
});
