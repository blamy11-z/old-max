import type { Chapter } from "./core/chapters.ts";
import { type Bio, biography, isOld, isWarm, type Lift, type Session, warmLine } from "./core/lives.ts";
import type { Unit } from "./core/types.ts";
import { dateLong, dateNear, daysBetween, num, span } from "./core/units.ts";

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
export const nth = (i: number) => ORD[i] ?? `${i + 1}th`;
export const reps = (n: number) => `${n} rep${n === 1 ? "" : "s"}`;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** "Bench Press (Barbell)" is how Hevy files it. People say bench press. */
export const plain = (title: string) => title.replace(/\s*\((barbell|dumbbell|cable|machine|kettlebell|smith machine)\)\s*$/i, "");

/** What a weight is on a given day, and the words around it. */
export interface Standing { word: string; note: string; heat: number; hot: boolean }
export function standing(lift: Lift, w: number, i: number): Standing {
  const s = lift.sessions[i]!, reign = lift.reigns.find((r) => r.w === w) ?? null, heat = w / s.best;
  const set = s.sets.findIndex((x) => x.w === w), here = set >= 0 ? s.sets[set]! : null;
  const did = here ? `${reps(Math.max(...s.sets.filter((x) => x.w === w).map((x) => x.reps)))} in the ${nth(set)} set` : "";
  const from = reign ? reign.from : lift.reigns.find((r) => r.w >= w)?.from ?? 0;
  if (i < from) return { word: "too heavy", note: "not lifted yet", heat: Math.max(1.02, heat), hot: true };
  let last: Session | null = null;
  for (let k = i; k >= 0 && !last; k--) if (lift.sessions[k]!.sets.some((x) => x.w === w)) last = lift.sessions[k]!;
  const note = did || (last ? `last lifted ${dateNear(last.t, s.t)}` : "not lifted yet");
  if (reign && (reign.until === null || i < reign.until)) return { word: reign.start ? "your heaviest" : "your max", note, heat: Math.max(1, heat), hot: true };
  const warm = last?.sets.some((x) => x.w === w && isWarm(x));
  if (heat >= 0.97) return { word: "heavy again", note, heat, hot: true };
  // Not touched for half a year: neither a warm-up nor a work set, only light.
  if (heat < warmLine() && last && daysBetween(last.t, s.t) > 180) return { word: "light now", note, heat, hot: false };
  return { word: warm && heat < warmLine() ? "your warm-up" : "a work set", note, heat, hot: false };
}

export interface Line { big: string; small: string }
export function say(c: Chapter, unit: Unit): Line {
  const u = ` ${unit}`;
  switch (c.kind) {
    case "heaviest": return { big: `${num(c.w)} is your new max`, small: `${reps(c.reps)}. ${num(c.prev)}${u} held the top for ${span(c.held)}.` };
    case "cooled": return { big: `${num(c.w)} is a warm-up now`, small: `It was your max on ${dateLong(c.max)}, ${span(c.days)} ago. ${reps(c.reps)} on the way to ${num(c.next)}.` };
    case "reps": return { big: `${reps(c.reps)} at ${num(c.w)}`, small: `Your most at this weight. It was ${c.prev} on ${dateLong(c.prevT)}.` };
    case "back": return { big: `${num(c.w)} is back`, small: `${reps(c.reps)}, after ${span(c.days)} without it.` };
    case "hot": return { big: `${num(c.w)} got heavier`, small: `It is ${Math.round(c.now * 100)}% of what you can lift now. At your best, ${dateLong(c.peakT)}, it was ${Math.round(c.was * 100)}%.` };
  }
}

/** The days a max turned into something else, a word or two each, the important one first: one day it was a warm-up, after a break it was heavy again. */
export function turns(lift: Lift, w: number): { t: number; word: string }[] {
  const ss = lift.sessions, b = biography(lift, w), r = b?.reign, out: { t: number; word: string }[] = [];
  if (!b || !r) return out;
  let most = 0.04, peak: Session | null = null;
  for (let i = r.until ?? ss.length; i + 1 < ss.length; i++) {
    if (daysBetween(ss[i]!.t, ss[i + 1]!.t) < 35) continue;
    const top = ss.slice(i + 1, i + 15).reduce((m, s) => (s.best < m.best ? s : m)), rise = w / top.best - w / ss[i]!.best;
    if (rise > most) { most = rise; peak = top; }
  }
  if (b.cooled) out.push({ t: b.cooled, word: "warm-up" });
  if (peak) out.push({ t: peak.t, word: "after a break" });
  return out;
}

/** The same words about somebody else: the sample log is Walt's. */
export const his = (s: string) => s.replace(/\bYour\b/g, "His").replace(/\byour\b/g, "his");

/** One line that puts today's set next to the last twelve weeks. Two bare estimates side by side left people guessing which one was good news. */
export function worth(single: number, best: number, count: number): string {
  const s = Math.round(single), b = Math.round(best);
  if (count <= 1) return `Your last twelve weeks point to about ${num(b)} for one rep.`;
  const set = `Today's set is worth about ${num(s)} for one rep`;
  return s > b ? `${set}, up from ${num(b)}.` : s === b ? `${set}, level with your best now.` : `${set}. Your best now is about ${num(b)}.`;
}

/** What the chart says about the spot under the pointer. The best is an estimate, so an old max can pass it after a break. */
export const pointed = (s: { w: number; t: number; heat: number }) => `${dateLong(s.t)}: ${num(s.w)} was ${s.heat >= 1 ? "as good as a max" : `${Math.round(s.heat * 100)}% of the best`} that day.`;

/** A weight's life as short facts: label and value. */
export function facts(lift: Lift, b: Bio): [string, string][] {
  const out: [string, string][] = [], end = lift.sessions.length - 1, r = b.reign;
  if (r) {
    const from = lift.sessions[r.from]!.t, until = r.until === null ? null : lift.sessions[r.until]!.t;
    out.push([r.start ? "Where you started" : "Your max", until === null ? `since ${dateLong(from)}` : `${dateLong(from)}, for ${span(Math.max(1, Math.round((until - from) / 86_400_000)))}`]);
    if (isOld(r, end) && b.cooled) out.push(["First warm-up", `${dateLong(b.cooled)}, ${span(Math.round((b.cooled - from) / 86_400_000))} later`]);
    else if (isOld(r, end) && b.backed) out.push(["First back-off set", dateLong(b.backed)]);
  } else out.push(["First lifted", dateLong(b.first.t)]);
  out.push(["Most reps", `${b.most.reps}, on ${dateLong(b.most.t)}`]);
  out.push(["Lifted on", `${b.days} day${b.days === 1 ? "" : "s"}, ${reps(b.reps)} in all`]);
  const now = lift.sessions[end]!, ago = [...lift.sessions].reverse().find((s) => s.t <= now.t - 351 * 86_400_000 && s.t >= now.t - 379 * 86_400_000);
  if (ago) out.push(["A year ago", `${Math.round((b.w / ago.best) * 100)}% of your best. Now ${Math.round((b.w / now.best) * 100)}%`]);
  out.push(["Last time", `${reps(b.last.reps)} on ${dateLong(b.last.t)}`]);
  return out;
}
