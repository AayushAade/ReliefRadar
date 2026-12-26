/** Where the camera stands and what the model shows at each step of the scroll. */

export interface Step {
  /** Camera position and target, in units of 680 km from the middle of the model. */
  eye: [number, number, number];
  at: [number, number, number];
  /** How far the picture is pushed sideways, as a share of the screen, to leave room for text. */
  shift: number;
  water: number;
  signals: number;
  sorted: number;
  merged: number;
  teams: number;
  rain: number;
}

export const STEPS: Record<string, Step> = {
  hero: { eye: [-2.5, 3.3, 5.0], at: [0.1, 0, 0.12], shift: 0.21, water: 0, signals: 0.45, sorted: 0, merged: 0, teams: 0, rain: 1 },
  flood: { eye: [1.5, 1.6, 3.1], at: [0.72, 0, -0.1], shift: 0.2, water: 1, signals: 0.12, sorted: 0, merged: 0, teams: 0, rain: 1 },
  listen: { eye: [0.1, 3.3, 5.1], at: [0.12, 0.05, 0.2], shift: -0.2, water: 0.8, signals: 1, sorted: 0, merged: 0, teams: 0, rain: 0.5 },
  understand: { eye: [1.9, 1.7, 2.2], at: [0.85, 0.05, -0.45], shift: 0.2, water: 0.75, signals: 1, sorted: 1, merged: 0, teams: 0, rain: 0.15 },
  connect: { eye: [-2.0, 1.6, 3.7], at: [-0.72, 0, 1.45], shift: -0.21, water: 0.7, signals: 1, sorted: 1, merged: 1, teams: 0, rain: 0 },
  respond: { eye: [-0.5, 4.9, 4.2], at: [0.1, 0, 0.3], shift: 0.2, water: 0.55, signals: 1, sorted: 1, merged: 1, teams: 1, rain: 0 },
};
export type StepName = keyof typeof STEPS;

const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Step["eye"], b: Step["eye"], t: number): Step["eye"] => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Blend between steps. `p` runs from 0 to the last step; each step holds still for a while around whole numbers. */
export function between(p: number, steps: Step[]): Step {
  const last = steps.length - 1;
  const c = Math.max(0, Math.min(last, p));
  const i = Math.min(last - 1, Math.floor(c));
  if (last < 1) return steps[0]!;
  const t = ease(Math.max(0, Math.min(1, (c - i - 0.18) / 0.64)));
  const a = steps[i]!;
  const b = steps[i + 1]!;
  return {
    eye: mix3(a.eye, b.eye, t),
    at: mix3(a.at, b.at, t),
    shift: mix(a.shift, b.shift, t),
    water: mix(a.water, b.water, t),
    signals: mix(a.signals, b.signals, t),
    sorted: mix(a.sorted, b.sorted, t),
    merged: mix(a.merged, b.merged, t),
    teams: mix(a.teams, b.teams, t),
    rain: mix(a.rain, b.rain, t),
  };
}

/** Places on the model, longitude first. Priority decides the pin colour. */
export const PINS: { name: string; lon: number; lat: number; tone: "critical" | "high" | "medium"; from: [number, number] }[] = [
  { name: "Majuli", lon: 94.17, lat: 26.95, tone: "critical", from: [91.75, 26.18] },
  { name: "Darbhanga", lon: 85.9, lat: 26.15, tone: "critical", from: [85.14, 25.59] },
  { name: "Chengannur", lon: 76.615, lat: 9.318, tone: "critical", from: [76.26, 9.94] },
  { name: "Chennai", lon: 80.22, lat: 12.98, tone: "critical", from: [79.13, 12.92] },
  { name: "Silchar", lon: 92.8, lat: 24.83, tone: "high", from: [91.88, 25.57] },
  { name: "Kendrapara", lon: 86.42, lat: 20.5, tone: "high", from: [85.83, 20.27] },
  { name: "Vijayawada", lon: 80.65, lat: 16.51, tone: "high", from: [81.78, 17.0] },
  { name: "Chiplun", lon: 73.51, lat: 17.53, tone: "high", from: [73.86, 18.52] },
  { name: "Rudraprayag", lon: 78.98, lat: 30.28, tone: "high", from: [78.03, 30.32] },
  { name: "Ghatal", lon: 87.72, lat: 22.67, tone: "high", from: [88.36, 22.56] },
  { name: "Vadodara", lon: 73.2, lat: 22.3, tone: "medium", from: [72.59, 23.03] },
  { name: "Firozpur", lon: 74.6, lat: 30.93, tone: "medium", from: [76.79, 30.74] },
  { name: "Prayagraj", lon: 81.84, lat: 25.44, tone: "medium", from: [83.01, 25.32] },
  { name: "Srinagar", lon: 74.81, lat: 34.09, tone: "medium", from: [74.86, 32.73] },
];
