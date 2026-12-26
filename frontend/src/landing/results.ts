/**
 * Figures quoted on the landing page, which must read the same when the server is asleep.
 * tests/results.test.ts checks them against backend/data/evaluation.json.
 */
export const RESULTS = {
  trained: 41281,
  events: 11,
  tested: 1582,
  accuracy: 0.722,
  keywordAccuracy: 0.567,
  f1: 0.703,
  keywordF1: 0.51,
  newPlaceF1: 0.652,
  requestsFound: 0.487,
} as const;
export const PLACES = "550,000";
