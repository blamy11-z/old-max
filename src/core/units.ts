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

const PLATES: Record<Unit, number[]> = { lb: [45, 35, 25, 10, 5, 2.5, 1.25], kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25] };
export const BAR: Record<Unit, number> = { lb: 45, kg: 20 };

export interface Load {
  bar: number;
  /** Plates on one side, heaviest first. */
  side: number[];
  /** What no plate covers, for both sides together. */
  rest: number;
}

/** Which plates make this weight on a standard bar. */
export function plates(weight: number, unit: Unit): Load {
  const bar = Math.min(BAR[unit], weight);
  let left = (weight - bar) / 2;
  const side: number[] = [];
  for (const p of PLATES[unit]) while (left >= p - 1e-6 && side.length < 12) { side.push(p); left -= p; }
  return { bar, side, rest: Math.max(0, Math.round(left * 200) / 100) };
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
  if (/smith/i.test(title) || e === "machine") return "stack";
  if (e === "dumbbell" || e === "kettlebell" || e === "barbell") return e;
  return IN_TITLE.find(([, words]) => words.test(title))?.[0] ?? "other";
}

const LESS_IS_HARDER = /assisted|destekli|assistit|asistid|assistid|unterst[uü]tzt|assisté/i;
/** Assisted lifts count backwards, and time or distance has no weight to follow. */
export function followable(title: string, t?: TemplateInfo): boolean {
  if (t && !/^(weight_reps|weight_only|bodyweight_weighted|reps_only|weighted_bodyweight|custom)?$/.test(t.type)) return false;
  return !LESS_IS_HARDER.test(title);
}

const DAY = 86_400_000;
export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
export const dateLong = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const dateShort = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "11 days", "9 weeks", "14 months", "2 years": the way people say it. */
export function span(days: number): string {
  const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (days < 21) return s(days, "day");
  if (days < 84) return s(Math.round(days / 7), "week");
  if (days < 700) return s(Math.round(days / 30.44), "month");
  const y = Math.round((days / 365.25) * 2) / 2;
  return y % 1 ? `${Math.floor(y)}½ years` : s(y, "year");
}
