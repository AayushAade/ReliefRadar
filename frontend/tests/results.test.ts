import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PLACES, RESULTS } from "../src/landing/results.ts";
import { FORM_LANGUAGES, WORDS } from "../src/lib/report-words.ts";

const data = (name: string) => JSON.parse(readFileSync(new URL(`../../backend/data/${name}`, import.meta.url), "utf8"));

test("the landing page quotes the filter's measured results", () => {
  const e = data("evaluation.json");
  const requests = e.classes.find((c: { label: string }) => c.label === "requests_or_urgent_needs");
  assert.deepEqual(
    { ...RESULTS, requestsFound: RESULTS.requestsFound.toFixed(2) },
    {
      trained: e.train_size,
      events: e.events,
      tested: e.test_size,
      accuracy: e.accuracy,
      keywordAccuracy: e.baseline_accuracy,
      f1: e.weighted_f1,
      keywordF1: e.baseline_weighted_f1,
      newPlaceF1: e.new_place.weighted_f1,
      requestsFound: requests.recall.toFixed(2),
    },
  );
  const p = data("places.json");
  assert.ok(p.villages + p.places.length >= Number(PLACES.replace(",", "")));
});

test("the report form says everything in every language it offers", () => {
  assert.equal(FORM_LANGUAGES.length, 12);
  const keys = Object.keys(WORDS.en).sort();
  for (const l of FORM_LANGUAGES) {
    assert.deepEqual(Object.keys(WORDS[l]).sort(), keys, l);
    assert.equal(Object.keys(WORDS[l].needs).length, 6, l);
    assert.match(WORDS[l].call, /112/, l);
    if (l !== "en") for (const [k, v] of Object.entries(WORDS[l])) assert.notEqual(v, WORDS.en[k as keyof typeof WORDS.en], `${l} ${k}`);
  }
});
