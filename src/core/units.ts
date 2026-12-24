import type { Gear, TemplateInfo, Unit } from "./types.ts";

export const KG_PER_LB = 0.45359237;
const STEP: Record<Unit, number> = { lb: 0.5, kg: 0.25 };

/** Hevy stores kilograms. 83.91 kg is somebody's 185 lb, so weights are read in the unit they were loaded in. */
export function inUnit(kg: number, unit: Unit): number {
  const v = unit === "lb" ? kg / KG_PER_LB : kg;
  return Math.round(v / STEP[unit]) * STEP[unit];
}
export const toKg = (v: number, unit: Unit) => (unit === "lb" ? v * KG_PER_LB : v);

export const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString("en-US") : String(Math.round(v * 100) / 100));

export const PLATES: Record<Unit, number[]> = { lb: [45, 35, 25, 10, 5, 2.5, 1.25], kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25] };
export const BAR: Record<Unit, number> = { lb: 45, kg: 20 };
/** Bars people really have: Olympic, women's, technique, trap, safety squat. */
export const BARS: Record<Unit, number[]> = { lb: [15, 25, 33, 35, 45, 55, 60, 65], kg: [7.5, 10, 15, 20, 25, 30] };

/** The bar and plates of the gym this page is used in. */
export interface Kit { bar: number; plates: number[] }
const standard = (u: Unit): Kit => ({ bar: BAR[u], plates: PLATES[u].filter((p) => p >= (u === "lb" ? 2.5 : 1.25)) });
const mine: Record<Unit, Kit> = { lb: standard("lb"), kg: standard("kg") };
export const kit = (u: Unit): Kit => mine[u];
export function setKit(u: Unit, k: Kit | null) { mine[u] = k ? { bar: k.bar, plates: [...k.plates].sort((a, b) => b - a) } : standard(u); }

export interface Load {
  bar: number;
  /** Plates on one side, heaviest first. */
  side: number[];
  /** What no plate covers, for both sides together. */
  rest: number;
}

/* Plate math in eighths, so that 1.25 and 0.25 stay whole numbers. */
const E = 8;
/** last[n]: the last plate of the shortest pile that weighs n eighths. 0: these plates can't make it. */
let piles: { key: string; last: number[]; size: number[] } | null = null;
function pile(upto: number, sizes: number[]) {
  const key = sizes.join();
  if (!piles || piles.key !== key || piles.last.length <= upto) {
    const n = Math.max(upto, 2400), last = new Array<number>(n + 1).fill(0), size = new Array<number>(n + 1).fill(Infinity), p8 = sizes.map((p) => Math.round(p * E));
    size[0] = 0;
    for (let i = 1; i <= n; i++) for (const p of p8) if (p <= i && size[i - p]! + 1 < size[i]!) { size[i] = size[i - p]! + 1; last[i] = p; }
    piles = { key, last, size };
  }
  return piles;
}
const LIMIT = 1000;

/** Which plates make this weight on your bar, as few as possible. What your own plates can't do is left in `rest`. */
export function plates(weight: number, unit: Unit): Load {
  const k = mine[unit], bar = Math.min(k.bar, weight), want = Math.min(LIMIT * E, Math.floor(((weight - bar) / 2) * E + 1e-6)), p = pile(want, k.plates), side: number[] = [];
  let n = want;
  while (n > 0 && p.size[n] === Infinity) n--;
  const made = n;
  while (n > 0) { side.push(p.last[n]! / E); n -= p.last[n]!; }
  return { bar, side: side.sort((x, y) => y - x), rest: Math.max(0, Math.round((weight - bar - (2 * made) / E) * 100) / 100) };
}

/** The closest weight you can really load. */
export function loadable(w: number, unit: Unit, gear: Gear): number {
  if (gear !== "barbell") { const s = unit === "lb" ? 5 : 2.5; return Math.max(s, Math.round(w / s) * s); }
  const { bar, plates: own } = mine[unit], want = ((w - bar) / 2) * E;
  if (want <= 0) return bar;
  const n = Math.min(LIMIT * E, Math.round(want)), p = pile(n + Math.ceil(Math.max(...own) * E), own);
  for (let d = 0; d <= p.last.length; d++) for (const i of [n - d, n + d]) if (i >= 0 && p.size[i] !== undefined && p.size[i] !== Infinity) return bar + (2 * i) / E;
  return bar;
}

/** The next weight up or down that your plates, pins or dumbbells can make. */
export function nextLoad(w: number, unit: Unit, gear: Gear, by: 1 | -1): number {
  if (gear !== "barbell") { const s = unit === "lb" ? 5 : 2.5; return Math.max(s, by > 0 ? (Math.floor(w / s + 1e-6) + 1) * s : (Math.ceil(w / s - 1e-6) - 1) * s); }
  const { bar, plates: own } = mine[unit], at = ((w - bar) / 2) * E;
  if (by < 0 ? at <= 0 : at < 0) return by < 0 ? w : bar;
  let n = by > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
  const p = pile(Math.max(0, n) + Math.ceil(Math.max(...own) * E), own);
  while (n > 0 && n <= LIMIT * E && p.size[n] === Infinity) n += by;
  return n > LIMIT * E ? w : bar + (2 * n) / E;
}

/** The same weight in the other unit, as close as this gym can load it. */
export function across(w: number, from: Unit, to: Unit, gear: Gear): number {
  if (from === to) return w;
  const v = inUnit(toKg(w, from), to), low = nextLoad(v + 0.01, to, gear, -1), high = nextLoad(low, to, gear, 1);
  return high - v < v - low ? high : low;
}

/** An export file has no equipment column, only the title, and Hevy translates titles into the language of the app. */
const IN_TITLE: [Gear, RegExp][] = [
  ["dumbbell", /dumbbell|dambıl|manubri|mancuern|kurzhantel|halt[eè]re/i],
  ["kettlebell", /kettlebell|girya|pesa rusa/i],
  ["stack", /machine|cable|smith|lever\b|macchin|makine|m[aá]quina|maschine|\bcavo|\bcavi\b|polea|polia|kablo|kabel|pulldown|pushdown|pressdown|leg press|hack squat|pec deck|face pull|leg (extension|curl)|crossover/i],
  ["barbell", /barbell|deadlift|\bbar\b|bilanciere|langhantel|\bbarra\b|\bbarre\b|\bhalter\b/i],
];
export function gearOf(title: string, t?: TemplateInfo): Gear {
  const e = t?.equipment ?? "";
  // Hevy files weighted pull-ups and dips under machines. The weight hangs on a belt.
  if (/^(bodyweight_|weighted_)/.test(t?.type ?? "")) return "other";
  if (/smith/i.test(title) || e === "machine") return "stack";
  if (e === "dumbbell" || e === "kettlebell" || e === "barbell") return e;
  // Bands, loose plates, straps: known, and none of the things we draw.
  if (e && e !== "none") return "other";
  return IN_TITLE.find(([, words]) => words.test(title))?.[0] ?? "other";
}

const LESS_IS_HARDER = /assisted|destekli|assistit|asistid|assistid|unterst[uü]tzt|assisté/i;
/** Assisted lifts count backwards, and time or distance has no weight to follow. */
export function followable(title: string, t?: TemplateInfo): boolean {
  if (t && !/^(weight_reps|weight_only|bodyweight_weighted|bodyweight_reps|reps_only|weighted_bodyweight|custom)?$/.test(t.type)) return false;
  return !LESS_IS_HARDER.test(title);
}

const DAY = 86_400_000;
export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
export const dateLong = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
/** The year is left out only when it is the year of the day it is read against. */
export const dateNear = (t: number, day: number) => new Date(t).getFullYear() === new Date(day).getFullYear() ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : dateLong(t);

/** "11 days", "9 weeks", "14 months", "2 years": the way people say it. */
export function span(days: number): string {
  const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (days < 21) return s(days, "day");
  if (days < 84) return s(Math.round(days / 7), "week");
  if (days < 700) return s(Math.round(days / 30.44), "month");
  const y = Math.round((days / 365.25) * 2) / 2;
  return y % 1 ? `${Math.floor(y)}½ years` : s(y, "year");
}
