import assert from "node:assert/strict";
import { test } from "node:test";
import { buckets, running, trends } from "../src/lib/history.ts";
import type { Incident, Message } from "../src/lib/types.ts";

const message = (at: number, status: string) => ({ at, status }) as Message;
const incident = (x: Partial<Incident>) => ({ status: "pending_review", created_at: 0, updated_at: 0, resolved_at: null, people: null, ...x }) as Incident;

test("a running total ends at the real total", () => {
  assert.deepEqual(
    running(
      [
        { at: 0, by: 1 },
        { at: 5, by: 2 },
        { at: 10, by: 3 },
      ],
      0,
      10,
      3,
    ),
    [1, 3, 6],
  );
  assert.deepEqual(running([], 0, 10, 3), [0, 0, 0]);
});

test("every finished message lands in exactly one bar", () => {
  const rows = [message(0, "kept"), message(5, "filtered"), message(10, "duplicate"), message(10, "processing"), message(11, "kept")];
  const out = buckets(rows, 0, 10, 4);
  assert.equal(
    out.reduce((s, b) => s + b.kept, 0),
    2,
  );
  assert.equal(
    out.reduce((s, b) => s + b.filtered, 0),
    1,
  );
  assert.equal(out[3]!.kept, 1, "a message at the very end belongs to the last bar");
});

test("closing an incident lowers the open count, and only resolving counts as resolved", () => {
  const t = trends([], [incident({ people: 4 }), incident({ people: 6, status: "resolved", resolved_at: 5 }), incident({ people: 2, status: "dismissed", updated_at: 5 })], 0, 10);
  assert.equal(t.active[0], 3);
  assert.equal(t.active.at(-1), 1);
  assert.equal(t.people.at(-1), 4);
  assert.equal(t.resolved.at(-1), 1);
});
