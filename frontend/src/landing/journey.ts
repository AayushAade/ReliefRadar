/** Where the camera stands and what the model shows at each step of the scroll. */

export interface Step {
  /** Camera position and target, in units of 100 km from the middle of the model. */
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
  hero: { eye: [-3.5, 2.6, 4.1], at: [0.05, 0, 0.15], shift: 0.19, water: 0, signals: 0.45, sorted: 0, merged: 0, teams: 0, rain: 1 },
  flood: { eye: [-1.75, 1.25, 3.05], at: [0.34, 0, 0.72], shift: 0.22, water: 1, signals: 0.12, sorted: 0, merged: 0, teams: 0, rain: 1 },
  listen: { eye: [-3.0, 2.2, 3.4], at: [0.1, 0.1, 0.2], shift: -0.2, water: 0.8, signals: 1, sorted: 0, merged: 0, teams: 0, rain: 0.5 },
  understand: { eye: [-2.1, 1.75, 3.2], at: [0.28, 0.1, 0.45], shift: 0.22, water: 0.75, signals: 1, sorted: 1, merged: 0, teams: 0, rain: 0.15 },
  connect: { eye: [-0.95, 1.2, 2.85], at: [0.46, 0, 0.92], shift: -0.21, water: 0.7, signals: 1, sorted: 1, merged: 1, teams: 0, rain: 0 },
  respond: { eye: [-1.7, 3.15, 3.1], at: [0.22, 0, 0.42], shift: 0.2, water: 0.55, signals: 1, sorted: 1, merged: 1, teams: 1, rain: 0 },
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
  { name: "Chengannur", lon: 76.615, lat: 9.318, tone: "critical", from: [76.36, 9.44] },
  { name: "Aluva", lon: 76.352, lat: 10.108, tone: "critical", from: [76.25, 9.97] },
  { name: "Chalakudy", lon: 76.333, lat: 10.301, tone: "high", from: [76.21, 10.52] },
  { name: "Ranni", lon: 76.784, lat: 9.386, tone: "critical", from: [76.99, 9.28] },
  { name: "Meppadi", lon: 76.136, lat: 11.555, tone: "high", from: [75.96, 11.45] },
  { name: "Munnar", lon: 77.06, lat: 10.089, tone: "high", from: [76.88, 9.85] },
  { name: "Nilambur", lon: 76.226, lat: 11.277, tone: "medium", from: [76.07, 11.05] },
  { name: "Kuttanad", lon: 76.42, lat: 9.38, tone: "high", from: [76.34, 9.6] },
  { name: "Palakkad", lon: 76.655, lat: 10.776, tone: "medium", from: [76.4, 10.7] },
  { name: "Iritty", lon: 75.68, lat: 11.985, tone: "medium", from: [75.43, 11.88] },
];
