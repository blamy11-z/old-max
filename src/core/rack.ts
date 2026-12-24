import { isOld, type Lift, type Reign, single } from "./lives.ts";
import type { Unit } from "./types.ts";
import { daysBetween, loadable, plates } from "./units.ts";

/** Everything the page knows while somebody stands in front of the bar. */

export interface Meeting { t: number; sets: { reps: number; rpe: number | null }[] }
/** The last days this exact weight was lifted, newest first. */
export function meetings(lift: Lift, w: number, n = 3): Meeting[] {
  const out: Meeting[] = [];
  for (let i = lift.sessions.length - 1; i >= 0 && out.length < n; i--) {
    const s = lift.sessions[i]!, sets = s.sets.filter((x) => x.w === w);
    if (sets.length) out.push({ t: s.t, sets: sets.map(({ reps, rpe }) => ({ reps, rpe })) });
  }
  return out;
}

/** The nearest weights to this one that were really lifted. */
export function neighbors(lift: Lift, w: number): { below: number | null; above: number | null } {
  let below: number | null = null, above: number | null = null;
  for (const s of lift.sessions) for (const x of s.sets) {
    if (x.w < w && (below === null || x.w > below)) below = x.w;
    if (x.w > w && (above === null || x.w < above)) above = x.w;
  }
  return { below, above };
}

export interface Rung { w: number; reps: number; max: Reign | null }
export interface WarmUp {
  rungs: Rung[];
  /** The day it is copied from. Null when the log has no warm-ups for this lift and the steps are ours. */
  from: { t: number; top: number } | null;
  /** A copied step was changed, because the plates of this gym can't make it. */
  fitted?: boolean;
}
const YEAR = 365, CLOSE = 0.12;

/**
 * The way up to a weight: the lighter sets of the last day that went about this heavy.
 * Nothing is made up as long as the log has one such day.
 */
export function warmUp(lift: Lift, target: number, unit: Unit): WarmUp {
  const end = lift.sessions.length - 1, now = lift.sessions[end]!.t;
  const dated = (w: number, reps: number): Rung => ({ w, reps, max: lift.reigns.find((r) => r.w === w && isOld(r, end)) ?? null });
  const way = (i: number) => {
    const by = new Map<number, number>();
    for (const x of lift.sessions[i]!.sets) if (x.role === "way" && x.w < target) by.set(x.w, x.reps);
    return [...by].sort((a, b) => a[0] - b[0]);
  };
  let best: { i: number; off: number } | null = null;
  for (let i = end; i >= 0 && daysBetween(lift.sessions[i]!.t, now) <= YEAR; i--) {
    const off = Math.abs(lift.sessions[i]!.top - target) / target;
    if (off > CLOSE || way(i).length < 2) continue;
    // The same weight wins over a newer day with a different one.
    if (!best || Math.round(off * 50) < Math.round(best.off * 50)) best = { i, off };
  }
  if (best) {
    const s = lift.sessions[best.i]!;
    const logged = way(best.i), fits = new Map<number, number>();
    for (const [x, reps] of logged) { const w = lift.gear === "barbell" ? loadable(x, unit, lift.gear) : x; if (w < target) fits.set(w, reps); }
    if (fits.size) return { rungs: [...fits].map(([w, reps]) => dated(w, reps)), from: { t: s.t, top: s.top }, fitted: logged.some(([x]) => !fits.has(x)) };
  }
  const bar = lift.gear === "barbell" ? plates(target, unit).bar : 0, seen = new Set<number>(), rungs: Rung[] = [];
  // A barbell gets the usual ramp from the empty bar. Dumbbells and machines need two easy sets, not five.
  const plan: [number, number][] = lift.gear === "barbell" ? [[0, 10], [0.45, 8], [0.65, 5], [0.8, 3], [0.9, 1]] : [[0.5, 10], [0.75, 5]];
  for (const [share, reps] of plan) {
    const w = share ? loadable(target * share, unit, lift.gear) : bar;
    if (w > 0 && w >= bar && w < target * 0.96 && !seen.has(w)) { seen.add(w); rungs.push(dated(w, reps)); }
  }
  return { rungs, from: null };
}

export interface Change { off: number[]; on: number[] }
/** What to take off and put on, one side, to get from one load to the next. */
export function change(a: number[], b: number[]): Change {
  const off = [...a], on: number[] = [];
  for (const p of b) { const k = off.indexOf(p); if (k >= 0) off.splice(k, 1); else on.push(p); }
  return { off, on };
}

export type Verdict =
  | { kind: "max"; prev: number }
  | { kind: "most"; prev: number; t: number }
  | { kind: "tie"; t: number }
  | { kind: "short"; by: number; most: number; t: number }
  | { kind: "first" };
/** Where a set just done stands against every set at the same weight. */
export function judge(lift: Lift, w: number, reps: number): { verdict: Verdict; single: number; best: number } {
  const top = Math.max(...lift.sessions.map((s) => s.top)), best = lift.sessions.at(-1)!.best;
  let most = 0, t = 0;
  for (const s of lift.sessions) for (const x of s.sets) if (x.w === w && x.reps > most) { most = x.reps; t = s.t; }
  const verdict: Verdict = w > top ? { kind: "max", prev: top } : !most ? { kind: "first" } : reps > most ? { kind: "most", prev: most, t } : reps === most ? { kind: "tie", t } : { kind: "short", by: most - reps, most, t };
  return { verdict, single: single(w, reps), best };
}
