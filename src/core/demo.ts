import type { Entry, SetKind, Workout } from "./types.ts";
import { toKg } from "./units.ts";

/**
 * Walt's log. Walt is a sample lifter: we wrote the plan he follows, the app works everything else out from the sets.
 * Always the same log: the random numbers are seeded and the last day is fixed.
 */
export const DEMO_NAME = "Walt";
const END = new Date(2026, 11, 22, 17, 40);
const WEEKS = 154;

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Plan {
  title: string;
  /** Best single in pounds at the first and the last week. */
  from: number;
  to: number;
  step: number;
  bar: number;
  /** Loads he stops at before the heavy set, the ones that are quick to put on the bar. */
  stops: number[];
  top: [number, number][];
  /** Days he went for one heavy set: week, pounds, reps. */
  tests?: [number, number, number][];
  back: number;
}

const PLANS: Record<string, Plan> = {
  bench: { title: "Bench Press (Barbell)", from: 100, to: 249, step: 5, bar: 45, stops: [45, 95, 135, 185, 225], top: [[0.86, 3], [0.81, 5], [0.77, 6], [0.84, 4]], back: 0.84,
    tests: [[9, 115, 1], [20, 135, 1], [34, 155, 1], [47, 170, 1], [60, 185, 1], [73, 205, 1], [112, 225, 1], [131, 235, 1], [154, 245, 1]] },
  squat: { title: "Squat (Barbell)", from: 130, to: 345, step: 5, bar: 45, stops: [45, 135, 185, 225, 275, 315], top: [[0.85, 4], [0.8, 6], [0.87, 3]], back: 0.75,
    tests: [[15, 165, 2], [23, 185, 1], [41, 225, 1], [56, 250, 1], [72, 275, 1], [117, 315, 1], [140, 330, 1]] },
  dead: { title: "Deadlift (Barbell)", from: 170, to: 408, step: 5, bar: 45, stops: [135, 225, 315, 365], top: [[0.86, 3], [0.8, 5], [0.88, 2]], back: 0,
    tests: [[12, 205, 1], [18, 225, 1], [38, 275, 1], [57, 315, 1], [76, 345, 1], [115, 365, 1], [135, 385, 1], [152, 405, 1]] },
  press: { title: "Overhead Press (Barbell)", from: 70, to: 158, step: 5, bar: 45, stops: [45, 95, 135], top: [[0.84, 5], [0.79, 6], [0.88, 3]], back: 0.8,
    tests: [[24, 95, 1], [45, 115, 1], [79, 135, 1], [149, 155, 1]] },
  row: { title: "Bent Over Row (Barbell)", from: 100, to: 220, step: 5, bar: 45, stops: [95, 135], top: [[0.75, 8], [0.7, 10]], back: 0 },
  incline: { title: "Incline Bench Press (Dumbbell)", from: 42, to: 92, step: 5, bar: 0, stops: [30, 50], top: [[0.76, 9], [0.8, 8]], back: 0 },
  pulldown: { title: "Lat Pulldown (Cable)", from: 110, to: 205, step: 5, bar: 0, stops: [100, 130], top: [[0.74, 10], [0.78, 8]], back: 0 },
  legpress: { title: "Leg Press (Machine)", from: 250, to: 640, step: 10, bar: 0, stops: [180, 270, 360, 450], top: [[0.76, 10], [0.8, 8]], back: 0 },
  rdl: { title: "Romanian Deadlift (Barbell)", from: 120, to: 285, step: 5, bar: 45, stops: [135, 185], top: [[0.74, 8], [0.78, 7]], back: 0 },
  curl: { title: "Bicep Curl (Dumbbell)", from: 24, to: 48, step: 5, bar: 0, stops: [20], top: [[0.74, 10], [0.8, 8]], back: 0 },
};

const DAYS: Record<number, (keyof typeof PLANS)[]> = {
  2: ["bench", "incline", "row", "curl"],
  4: ["squat", "rdl", "legpress"],
  6: ["dead", "press", "pulldown"],
};
const NAMES: Record<number, string> = { 2: "Push and pull", 4: "Legs", 6: "Saturday heavy" };

/** Seven weeks away in the summer of 2025, and the slow climb after it. */
const AWAY: [number, number] = [82, 89];

function strength(p: Plan, week: number): number {
  const x = week / WEEKS;
  const base = p.from + (p.to - p.from) * (1 - Math.exp(-1.7 * x)) / (1 - Math.exp(-1.7));
  if (week < AWAY[0]) return base;
  const since = week - AWAY[1];
  const lost = since < 0 ? 0 : 0.17 * Math.exp(-since / 9);
  return base * (1 - lost);
}

export function demoLog(): Workout[] {
  const rnd = random(1987);
  const out: Workout[] = [];
  const last = new Date(END);
  for (let back = WEEKS * 7; back >= 0; back--) {
    const day = new Date(last.getFullYear(), last.getMonth(), last.getDate() - back, 17, 20 + Math.floor(rnd() * 40));
    const plan = DAYS[day.getDay()];
    const week = Math.floor((WEEKS * 7 - back) / 7);
    const tested = plan?.some((k) => PLANS[k]!.tests?.some((x) => x[0] === week));
    const skip = rnd() < 0.09 && !tested;
    if (!plan || skip || (week >= AWAY[0] && week < AWAY[1])) continue;
    const entries: Entry[] = plan.map((k) => {
      const p = PLANS[k]!;
      const round = (v: number) => Math.max(p.bar, Math.round(v / p.step) * p.step);
      const [share, usual] = p.top[(week + plan.indexOf(k)) % p.top.length]!;
      const test = p.tests?.find((x) => x[0] === week);
      const best = strength(p, week) * (0.985 + rnd() * 0.03);
      const top = test ? test[1] : round(best * share), reps = test ? test[2] : usual;
      const sets: Entry["sets"] = [];
      const add = (w: number, r: number, kind: SetKind = "normal") => sets.push({ kg: Math.round(toKg(w, "lb") * 1e4) / 1e4, reps: r, kind, rpe: null });
      for (const w of p.stops) {
        const h = w / best;
        if (w > top * 0.94 || (w === p.bar && best > 200)) continue;
        add(w, h < 0.42 ? 10 : h < 0.6 ? 8 : h < 0.8 ? 5 : h < 0.9 ? 3 : 2, h < 0.42 ? "warmup" : "normal");
      }
      add(top, reps);
      if (reps >= 4) { add(top, reps - (rnd() < 0.4 ? 1 : 0)); if (rnd() < 0.7) add(top, reps - (rnd() < 0.6 ? 1 : 0)); }
      if (p.back) add(round(top * p.back), Math.min(12, reps + (test ? 5 : 3)));
      return { ex: k, title: p.title, sets };
    });
    out.push({ id: `walt-${out.length + 1}`, title: NAMES[day.getDay()]!, t: day.getTime(), entries });
  }
  return out;
}
