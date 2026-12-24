import type { Lift } from "./lives.ts";
import { daysBetween } from "./units.ts";

export type Chapter =
  | { kind: "heaviest"; w: number; reps: number; prev: number; held: number }
  | { kind: "cooled"; w: number; reps: number; max: number; days: number; next: number }
  | { kind: "reps"; w: number; reps: number; prev: number; prevT: number }
  | { kind: "back"; w: number; reps: number; days: number }
  | { kind: "hot"; w: number; was: number; now: number; peakT: number };

const LONG_AWAY = 120;
const LOST = 0.07;

/** What changed for your weights on one day. An ordinary day says nothing, and that is fine. */
export function chapters(lift: Lift, i: number): Chapter[] {
  const s = lift.sessions[i];
  if (!s || i < 2) return [];
  const out: Chapter[] = [];
  const before = lift.sessions.slice(0, i);
  const reign = lift.reigns.find((r) => r.from === i && !r.start);
  if (reign) {
    const prev = lift.reigns[lift.reigns.indexOf(reign) - 1]!;
    out.push({ kind: "heaviest", w: reign.w, reps: reign.reps, prev: prev.w, held: daysBetween(lift.sessions[prev.from]!.t, s.t) });
  }
  const seen = new Set<number>();
  for (const x of s.sets) {
    if (seen.has(x.w)) continue;
    seen.add(x.w);
    const reps = Math.max(...s.sets.filter((y) => y.w === x.w).map((y) => y.reps));
    const days = before.filter((b) => b.sets.some((y) => y.w === x.w));
    const old = lift.reigns.find((r) => r.w === x.w && !r.start && r.from < i && r.until !== null && r.until <= i);
    if (old && x.role === "way" && !days.some((b) => b.t > lift.sessions[old.from]!.t && b.sets.some((y) => y.w === x.w && y.role === "way"))) {
      const max = lift.sessions[old.from]!.t;
      out.push({ kind: "cooled", w: x.w, reps, max, days: daysBetween(max, s.t), next: s.top });
      continue;
    }
    const last = days.at(-1);
    const wasMax = lift.reigns.some((r) => r.w === x.w && r.from < i);
    if (wasMax && last && daysBetween(last.t, s.t) >= LONG_AWAY && x.heat >= 0.7) {
      out.push({ kind: "back", w: x.w, reps, days: daysBetween(last.t, s.t) });
      continue;
    }
    if (days.length >= 2 && x.heat >= 0.75) {
      let prev = 0, prevT = 0;
      for (const b of days) for (const y of b.sets) if (y.w === x.w && y.reps > prev) (prev = y.reps), (prevT = b.t);
      if (reps > prev) out.push({ kind: "reps", w: x.w, reps, prev, prevT });
    }
  }
  const hot = heatedUp(lift, i);
  if (hot && !(i > 0 && heatedUp(lift, i - 1))) out.push(hot);
  return out;
}

/** The day your log says the same weight has become harder again. */
function heatedUp(lift: Lift, i: number): Extract<Chapter, { kind: "hot" }> | null {
  const s = lift.sessions[i]!;
  let peak = lift.sessions[0]!;
  for (const b of lift.sessions.slice(0, i)) if (b.best > peak.best) peak = b;
  if (s.best > peak.best * (1 - LOST)) return null;
  return { kind: "hot", w: s.top, was: s.top / peak.best, now: s.top / s.best, peakT: peak.t };
}
