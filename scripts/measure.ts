/**
 * Runs the same code the app runs over public training logs and writes totals only.
 *   node scripts/measure.ts <folder with csv files> [results/logs.json]
 * The logs are files people committed to their own public GitHub repositories (Hevy and Strong exports).
 * They are not ours to republish, so neither the files nor any single person's numbers are kept here.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chapters } from "../src/core/chapters.ts";
import { parseCsv, parseWhen, readHevyCsv } from "../src/core/csv.ts";
import { biography, buildLifts, coolDays, isOld, isWarm, median, stories, wayUp } from "../src/core/lives.ts";
import type { Unit, Workout } from "../src/core/types.ts";
import { warmUp } from "../src/core/rack.ts";
import { daysBetween, KG_PER_LB } from "../src/core/units.ts";

const dir = process.argv[2]!, out = process.argv[3] ?? "results/logs.json";

function strong(text: string): { workouts: Workout[]; pounds: boolean }[] {
  const semi = text.split("\n", 1)[0]!.split(";").length > 3;
  const rows = parseCsv(semi ? text.replace(/;/g, ",") : text);
  const head = rows.shift()!.map((h) => h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
  const c = (...n: string[]) => n.map((x) => head.indexOf(x)).find((i) => i >= 0) ?? -1;
  const D = c("date"), E = c("exercisename"), W = c("weight", "weightkg", "weightlbs"), R = c("reps"), O = c("setorder"), P = c("person"), U = c("weightunit"), RPE = c("rpe");
  if (D < 0 || E < 0 || W < 0 || R < 0) return [];
  const people = new Map<string, Map<number, Workout>>();
  let lb = 0, kg = 0;
  for (const r of rows) {
    const day = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(r[D] ?? "");
    const t = day ? new Date(+day[3]!, +day[1]! - 1, +day[2]!).getTime() : parseWhen((r[D] ?? "") + (/^\d{4}-\d\d-\d\d$/.test(r[D] ?? "") ? " 12:00" : ""));
    const title = r[E]?.trim(), order = r[O] ?? "";
    if (t === null || !title || /rest|note/i.test(order)) continue;
    if (/lb/i.test(r[U] ?? "") || head[W] === "weightlbs") lb++; else if (/kg/i.test(r[U] ?? "") || head[W] === "weightkg") kg++;
    const who = P >= 0 ? r[P]! : "";
    const m = people.get(who) ?? people.set(who, new Map()).get(who)!;
    const w = m.get(t) ?? m.set(t, { id: String(t), title: "", t, entries: [] }).get(t)!;
    let e = w.entries.at(-1);
    if (!e || e.title !== title) w.entries.push((e = { ex: title, title, sets: [] }));
    const v = parseFloat((r[W] ?? "").replace(",", ".")), n = parseFloat(r[R] ?? ""), rpe = parseFloat(r[RPE] ?? "");
    e.sets.push({ kg: v || 0, reps: n || 0, kind: /^w/i.test(order) ? "warmup" : "normal", rpe: rpe || null });
  }
  // Without a unit column the number is taken as it stands: every measure below is a ratio or a date.
  const pounds = lb > kg;
  return [...people.values()].map((m) => ({ workouts: [...m.values()], pounds }));
}

const people: { lifts: ReturnType<typeof buildLifts>; sets: number; hevy: boolean; unit: Unit }[] = [];
const marks: Set<string>[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".csv")).sort()) {
  const text = readFileSync(join(dir, f), "utf8");
  const hevy = /set_type/.test(text.split("\n", 1)[0]!);
  const got = hevy ? [readHevyCsv(text)] : strong(text);
  for (const g of got) {
    const sets = g.workouts.flatMap((w) => w.entries.flatMap((e) => e.sets.map((s) => `${new Date(w.t).toDateString()}|${e.title}|${s.kg}|${s.reps}`)));
    if (sets.length < 300) continue;
    const mark = new Set(sets);
    if (marks.some((m) => [...mark].filter((x) => m.has(x)).length > 0.5 * Math.min(m.size, mark.size))) continue;
    marks.push(mark);
    const unit: Unit = hevy && g.pounds ? "lb" : "kg";
    people.push({ lifts: buildLifts(g.workouts, unit), sets: sets.length, hevy, unit });
  }
}

const has = (f: (p: (typeof people)[number]) => boolean) => people.filter(f).length;
const cooled = people.map((p) => p.lifts.flatMap(coolDays));
const allCool = cooled.flat();
const lastDay = (l: { t: number }[]) => l.at(-1)!.t;

/** On how many training days is a warm-up a weight that used to be the heaviest ever? */
let days = 0, daysWith = 0, warmUps = 0, warmUpsOld = 0;
const chapterDays = { days: 0, with: 0 };
for (const p of people) {
  const by = new Map<number, boolean>(), ch = new Map<number, boolean>();
  for (const l of p.lifts) l.sessions.forEach((s, i) => {
    if (i < 10) return;
    const steps = wayUp(l, i);
    const old = steps.some((x) => isWarm(x.set) && isOld(x.max, i));
    by.set(s.t, (by.get(s.t) ?? false) || old);
    ch.set(s.t, (ch.get(s.t) ?? false) || chapters(l, i).length > 0);
    for (const x of steps) if (isWarm(x.set)) { warmUps++; if (isOld(x.max, i)) warmUpsOld++; }
  });
  days += by.size; daysWith += [...by.values()].filter(Boolean).length;
  chapterDays.days += ch.size; chapterDays.with += [...ch.values()].filter(Boolean).length;
}

/** Does "share of your best that day" follow how hard people said the set was? Sets of one to five reps with an RPE. */
const rpe: Record<string, number[]> = { "under 70%": [], "70 to 85%": [], "85 to 95%": [], "95% and up": [] };
const rpePeople = new Set<number>();
people.forEach((p, k) => p.lifts.forEach((l) => l.sessions.forEach((s, i) => {
  if (i < 5) return;
  for (const x of s.sets) if (x.rpe && x.rpe >= 5 && x.reps <= 5) { rpePeople.add(k); rpe[x.heat < 0.7 ? "under 70%" : x.heat < 0.85 ? "70 to 85%" : x.heat < 0.95 ? "85 to 95%" : "95% and up"]!.push(x.rpe); }
})));

/** Could "your maxes usually take N days" be sold as a forecast? Guess each one from the ones before it and see. */
const miss: number[] = [];
for (const p of people) for (const l of p.lifts) {
  const c = coolDays(l);
  for (let i = 3; i < c.length; i++) miss.push(Math.abs(c[i]! - median(c.slice(0, i))!) / Math.max(1, c[i]!));
}

/** What Today would say right now: the six most trained lifts of every Hevy log, at the last working weight. */
const today = { lifts: 0, copied: 0, ours: 0, withDate: 0 };
for (const p of people) if (p.hevy) for (const l of p.lifts.filter((x) => x.sessions.length >= 10).slice(0, 6)) {
  const s = l.sessions.at(-1)!, w = Math.max(0, ...s.sets.filter((x) => x.reps >= 3).map((x) => x.w)) || s.top, u = warmUp(l, w, p.unit);
  if (!u.rungs.length) continue;
  today.lifts++; if (u.from) today.copied++; else today.ours++;
  if (u.rungs.some((r) => r.max || r.past)) today.withDate++;
}

const gapBack = people.flatMap((p) => p.lifts.flatMap((l) => l.reigns.filter((r) => !r.start && r.until !== null).map((r) => biography(l, r.w)!).filter((b) => b.cooled)));
const result = {
  measured: "2026-12-24",
  source: "Hevy and Strong exports that people committed to their own public GitHub repositories. Totals only.",
  people: people.length, hevyFiles: has((p) => p.hevy), sets: people.reduce((a, p) => a + p.sets, 0),
  peopleWithCooledMax: has((p) => p.lifts.some((l) => coolDays(l).length > 0)),
  peopleWithStoryNow: has((p) => stories(p.lifts).length > 0),
  oldMaxes: people.reduce((a, p) => a + p.lifts.reduce((b, l) => b + l.reigns.filter((r) => isOld(r, l.sessions.length - 1)).length, 0), 0), cooledMaxes: allCool.length, medianDays: median(allCool),
  quarterDays: [...allCool].sort((a, b) => a - b)[allCool.length >> 2], threeQuarterDays: [...allCool].sort((a, b) => a - b)[Math.floor(allCool.length * 0.75)],
  moreRepsThanOnMaxDay: gapBack.filter((b) => b.most.reps > b.reign!.reps).length,
  trainingDays: days, trainingDaysWithOldMax: daysWith, warmUps, warmUpsOld, chapterDays, today,
  rpe: Object.fromEntries(Object.entries(rpe).map(([k, v]) => [k, { sets: v.length, median: median(v), mean: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }])),
  rpePeople: rpePeople.size,
  rpeSets: Object.values(rpe).reduce((a, v) => a + v.length, 0),
  forecast: { tried: miss.length, medianMissPercent: Math.round((median(miss) ?? 0) * 100) },
  oldestDayInLogs: Math.max(...people.map((p) => daysBetween(p.lifts[0]!.sessions[0]!.t, lastDay(p.lifts[0]!.sessions)))),
};
writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
console.log(result);
