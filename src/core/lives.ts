import type { Gear, SetKind, Templates, Unit, Workout } from "./types.ts";
import { daysBetween, followable, gearOf, inUnit } from "./units.ts";

/** "way": a heavier set follows on the same day. "back": the heavy one is already done. */
export type Role = "top" | "way" | "back";

export interface LiftSet {
  w: number;
  reps: number;
  kind: SetKind;
  rpe: number | null;
  role: Role;
  /** This weight as a share of the most you could lift that day, by your own log. */
  heat: number;
}

export interface Session {
  wid: string;
  title: string;
  t: number;
  sets: LiftSet[];
  top: number;
  /** Estimated single for that day, from the last twelve weeks of sets. */
  best: number;
}

/** The days on which a weight was the heaviest you had ever lifted. */
export interface Reign {
  w: number;
  reps: number;
  from: number;
  until: number | null;
  /** The first two days are you finding a starting weight, so they never count as an old max. */
  start: boolean;
}

export interface Lift {
  ex: string;
  title: string;
  gear: Gear;
  sessions: Session[];
  reigns: Reign[];
}

const WINDOW = 84;
/** The one meaning of "warm-up" here: a heavier set follows that day, and the weight is under this share of your best. */
export const WARM = 0.8;
let line = WARM;
export const warmLine = () => line;
/** People draw that line in different places, so the page can move it. */
export const setWarmLine = (share: number) => { line = share; };
export const isWarm = (x: LiftSet) => x.role === "way" && x.heat < line;
/** Epley. Past twelve reps the formula stops meaning much, so longer sets count as twelve. */
export const single = (w: number, reps: number) => (reps <= 1 ? w : w * (1 + Math.min(reps, 12) / 30));

export function buildLifts(workouts: Workout[], unit: Unit, templates: Templates = {}): Lift[] {
  const by = new Map<string, Lift>();
  for (const wo of [...workouts].sort((a, b) => a.t - b.t)) {
    const today = new Map<string, Session>();
    for (const e of wo.entries) {
      if (!followable(e.title, templates[e.ex])) continue;
      const sets = e.sets.filter((s) => s.kg > 0 && s.reps > 0);
      if (!sets.length) continue;
      let lift = by.get(e.ex);
      if (!lift) by.set(e.ex, (lift = { ex: e.ex, title: e.title, gear: gearOf(e.title, templates[e.ex]), sessions: [], reigns: [] }));
      lift.title = e.title;
      let s = today.get(e.ex);
      if (!s) {
        today.set(e.ex, (s = { wid: wo.id, title: wo.title, t: wo.t, sets: [], top: 0, best: 0 }));
        lift.sessions.push(s);
      }
      for (const x of sets) s.sets.push({ w: inUnit(x.kg, unit), reps: Math.round(x.reps), kind: x.kind, rpe: x.rpe, role: "top", heat: 0 });
    }
  }
  for (const lift of by.values()) finish(lift);
  return [...by.values()].sort((a, b) => b.sessions.length - a.sessions.length);
}

function finish(lift: Lift) {
  const ss = lift.sessions;
  let heaviest = 0;
  for (let i = 0; i < ss.length; i++) {
    const s = ss[i]!;
    s.top = Math.max(...s.sets.map((x) => x.w));
    s.sets.forEach((x, k) => {
      x.role = x.w === s.top ? "top" : s.sets.slice(k + 1).some((y) => y.w > x.w) ? "way" : "back";
    });
    for (let j = i; j >= 0 && daysBetween(ss[j]!.t, s.t) <= WINDOW; j--) for (const x of ss[j]!.sets) s.best = Math.max(s.best, single(x.w, x.reps));
    for (const x of s.sets) x.heat = x.w / s.best;
    if (s.top > heaviest) {
      const last = lift.reigns.at(-1);
      if (last) last.until = i;
      lift.reigns.push({ w: s.top, reps: Math.max(...s.sets.filter((x) => x.w === s.top).map((x) => x.reps)), from: i, until: null, start: i < 2 });
      heaviest = s.top;
    }
  }
}

export interface Step {
  set: LiftSet;
  /** The day this exact weight was the heaviest of your life, if it ever was. */
  max: Reign | null;
  /** The day you first lifted this much or more. */
  since: number;
}

/** One day of one lift, each set next to the day its weight was your max. */
export function wayUp(lift: Lift, i = lift.sessions.length - 1): Step[] {
  const s = lift.sessions[i];
  if (!s) return [];
  return s.sets.map((set) => {
    const max = lift.reigns.find((r) => r.w === set.w && r.from <= i) ?? null;
    const past = lift.reigns.find((r) => r.w >= set.w)!;
    return { set, max, since: lift.sessions[past.from]!.t };
  });
}

/** An old max: it held the top, something heavier took over, and it was not where you started. */
export const isOld = (r: Reign | null, i: number): r is Reign => !!r && !r.start && r.until !== null && r.until <= i && r.from < i;

export interface Bio {
  w: number;
  first: { t: number; reps: number };
  reign: Reign | null;
  /** First day it was a warm-up, after it had been your max. */
  cooled: number | null;
  /** A heavier set has followed it since, whatever share of the best it was. */
  passed: boolean;
  /** First day it was only a lighter set after the heavy one. */
  backed: number | null;
  most: { t: number; reps: number };
  last: { t: number; reps: number; role: Role };
  days: number;
  reps: number;
  heatThen: number;
  /** Share of today's best single. */
  heatNow: number;
}

export function biography(lift: Lift, w: number): Bio | null {
  let bio: Bio | null = null;
  const reign = lift.reigns.find((r) => r.w === w) ?? null;
  lift.sessions.forEach((s, i) => {
    const here = s.sets.filter((x) => x.w === w);
    if (!here.length) return;
    const reps = Math.max(...here.map((x) => x.reps));
    const role: Role = here.some((x) => x.role === "top") ? "top" : here.some((x) => x.role === "way") ? "way" : "back";
    bio ??= { w, first: { t: s.t, reps }, reign, cooled: null, passed: false, backed: null, most: { t: s.t, reps }, last: { t: s.t, reps, role }, days: 0, reps: 0, heatThen: here[0]!.heat, heatNow: 0 };
    if (reps > bio.most.reps) bio.most = { t: s.t, reps };
    if (bio.cooled === null && isOld(reign, i) && here.some(isWarm)) bio.cooled = s.t;
    if (role === "way" && isOld(reign, i)) bio.passed = true;
    if (role === "back" && bio.backed === null && isOld(reign, i)) bio.backed = s.t;
    bio.last = { t: s.t, reps, role };
    bio.days++;
    bio.reps += here.reduce((a, x) => a + x.reps, 0);
  });
  if (bio) (bio as Bio).heatNow = w / lift.sessions.at(-1)!.best;
  return bio;
}

/** Days from "heaviest ever" to warm-up, for every old max of a lift that got there. */
export function coolDays(lift: Lift): number[] {
  return lift.reigns
    .filter((r) => !r.start)
    .map((r) => ({ r, b: biography(lift, r.w) }))
    .filter((x) => x.b?.cooled)
    .map(({ r, b }) => daysBetween(lift.sessions[r.from]!.t, b!.cooled!));
}
export function median(a: number[]): number | null {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export interface Story {
  lift: Lift;
  reign: Reign;
  then: Session;
  now: Session;
  set: LiftSet;
  score: number;
  /** 3: a max for two weeks or more that is a warm-up now. 2: a short one. 1 and 0: still a work set. */
  rank: number;
}

const FRESH = 120, LASTED = 14;
/** Lifts with an old max that heavier sets now follow, best story first. Each lift tells the heaviest weight that has become a warm-up. */
export function stories(lifts: Lift[]): Story[] {
  const end = Math.max(0, ...lifts.map((l) => l.sessions.at(-1)?.t ?? 0));
  const out: Story[] = [];
  for (const lift of lifts) {
    let bestOfLift: Story | null = null;
    for (const reign of lift.reigns) {
      if (reign.start || reign.until === null) continue;
      const then = lift.sessions[reign.from]!;
      for (let i = lift.sessions.length - 1; i >= reign.until; i--) {
        const now = lift.sessions[i]!;
        if (daysBetween(now.t, end) > FRESH) break;
        const set = now.sets.find((x) => x.w === reign.w && x.role === "way");
        if (!set) continue;
        const heatThen = reign.w / then.best;
        const score = (heatThen - set.heat) * 100 + (reign.reps <= 1 ? 14 : reign.reps <= 3 ? 9 : reign.reps <= 5 ? 4 : 0)
          + (lift.gear === "barbell" ? 10 : 0) + Math.min(daysBetween(then.t, now.t), 730) / 60 + Math.max(0, Math.min(set.reps - reign.reps, 8));
        // The best story is a real max that lasted, and is a warm-up now. Three days on top is a stop on the way.
        const lasted = daysBetween(then.t, lift.sessions[reign.until]!.t) >= LASTED, rank = (isWarm(set) ? 2 : 0) + (lasted ? 1 : 0);
        const had = bestOfLift as Story | null;
        if (!had || rank > had.rank || (rank === had.rank && (rank >= 2 ? reign.w > had.reign.w : score > had.score))) bestOfLift = { lift, reign, then, now, set, score, rank };
        break;
      }
    }
    if (bestOfLift) out.push(bestOfLift);
  }
  return out.sort((a, b) => b.rank - a.rank || b.score - a.score);
}
