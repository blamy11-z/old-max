import type { SetKind, Workout } from "./types.ts";
import { KG_PER_LB } from "./units.ts";

/** Reads the file Hevy gives you under Settings, Export data. Everything happens on this device. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0]);
}

/** Hevy writes month names in the language of the phone. */
const MONTHS: Record<string, number> = {};
[
  "jan,ene,gen,oca,janv", "feb,fév,fev,şub,févr", "mar,mär,mrt,mars", "apr,abr,avr,nis", "may,mai,mag,maj,mei", "jun,giu,haz,juin",
  "jul,lug,tem,juil", "aug,ago,aoû,ağu,août", "sep,set,eyl,sept", "oct,okt,ott,out,eki", "nov,kas", "dec,dic,dez,déc,ara",
].forEach((names, m) => names.split(",").forEach((n) => (MONTHS[n] = m)));

export function parseWhen(s: string): number | null {
  const v = s.replace(/[\u202f\u00a0]/g, " ").trim();
  let m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(v);
  if (m) return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!).getTime();
  const at = (y: string, mon: string, d: string, h: string, min: string, ap?: string) => {
    const name = mon.toLowerCase().replace(/\.$/, "");
    const k = MONTHS[name] ?? MONTHS[name.slice(0, 3)];
    if (k === undefined) return null;
    const hour = ap ? (+h % 12) + (/p/i.test(ap) ? 12 : 0) : +h;
    return new Date(+y, k, +d, hour, +min).getTime();
  };
  m = /^(\d{1,2}) ([^\d\s,]+) (\d{4}),? (\d{1,2}):(\d\d)(?::\d\d)?(?: ?([AP]M))?/i.exec(v);
  if (m) return at(m[3]!, m[2]!, m[1]!, m[4]!, m[5]!, m[6]);
  m = /^([^\d\s,]+) (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d\d)(?::\d\d)?(?: ?([AP]M))?/i.exec(v);
  if (m) return at(m[3]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]);
  return null;
}

export class FileError extends Error {}

export function readHevyCsv(text: string): { workouts: Workout[]; pounds: boolean; skipped: number } {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  const head = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  const iTitle = col("exercise_title"), iStart = col("start_time"), iReps = col("reps");
  const pounds = col("weight_lbs") >= 0;
  const iW = pounds ? col("weight_lbs") : col("weight_kg");
  if (iTitle < 0 || iStart < 0 || iReps < 0 || iW < 0) throw new FileError("This is not a Hevy export. In the Hevy app: Profile, Settings, Export & Import Data, Export Workouts.");
  const iType = col("set_type"), iName = col("title"), iRpe = col("rpe");
  const by = new Map<string, Workout>();
  let skipped = 0;
  const f = (s?: string) => { const n = parseFloat((s ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  for (const r of rows) {
    const t = parseWhen(r[iStart] ?? "");
    const title = (r[iTitle] ?? "").trim();
    if (t === null || !title) { skipped++; continue; }
    const key = `${t}`;
    let w = by.get(key);
    if (!w) by.set(key, (w = { id: `file-${t}`, title: r[iName] ?? "", t, entries: [] }));
    let e = w.entries.at(-1);
    if (!e || e.title !== title) w.entries.push((e = { ex: title, title, sets: [] }));
    const weight = f(r[iW]), reps = f(r[iReps]);
    const kind = (r[iType] ?? "normal") as SetKind;
    e.sets.push({ kg: weight === null ? 0 : pounds ? weight * KG_PER_LB : weight, reps: reps ?? 0, kind: ["warmup", "failure", "dropset"].includes(kind) ? kind : "normal", rpe: iRpe >= 0 ? f(r[iRpe]) : null });
  }
  if (!by.size) throw new FileError("The file has the right columns but no workouts we could date.");
  return { workouts: [...by.values()].sort((a, b) => a.t - b.t), pounds, skipped };
}
