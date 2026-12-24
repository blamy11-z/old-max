import { describe, expect, it } from "vitest";
import { FileError, parseCsv, parseWhen, readHevyCsv } from "../src/core/csv.ts";

const HEAD = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"`;
const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).getTime();

describe("the Hevy export file", () => {
  it("reads quotes, commas and line breaks inside a cell", () => {
    expect(parseCsv('a,"b, ""c""\nd"\r\n1,2')).toEqual([["a", 'b, "c"\nd'], ["1", "2"]]);
  });
  it("reads every way Hevy writes a date", () => {
    expect(parseWhen("22 Dec 2026, 17:40")).toBe(at(2026, 12, 22, 17, 40));
    expect(parseWhen("Dec 22, 2026, 5:40 PM")).toBe(at(2026, 12, 22, 17, 40));
    expect(parseWhen("Dec 22, 2026, 12:05\u202fAM")).toBe(at(2026, 12, 22, 0, 5));
    expect(parseWhen("2026-12-22 17:40:00")).toBe(at(2026, 12, 22, 17, 40));
    expect(parseWhen("22 déc. 2026, 17:40")).toBe(at(2026, 12, 22, 17, 40));
    expect(parseWhen("yesterday")).toBeNull();
  });
  it("groups rows into workouts and keeps pounds as pounds", () => {
    const row = (ex: string, w: string, r: string, t = "22 Dec 2026, 17:40") => `"Push","${t}","","","${ex}","","","0","normal","${w}","${r}","","",""`;
    const got = readHevyCsv(["\uFEFF" + HEAD, row("Bench Press (Barbell)", "185", "5"), row("Bench Press (Barbell)", "245", "1"), row("Squat (Barbell)", "", "10"), row("Bench Press (Barbell)", "95", "5", "20 Dec 2026, 17:40")].join("\n"));
    expect(got.pounds).toBe(true);
    expect(got.workouts.map((w) => w.entries.map((e) => e.sets.length))).toEqual([[1], [2, 1]]);
    expect(got.workouts[1]!.entries[0]!.sets[0]!.kg).toBeCloseTo(83.9146, 3);
  });
  it("says what is wrong with another file", () => {
    expect(() => readHevyCsv("name,phone\nWalt,555")).toThrow(FileError);
    expect(() => readHevyCsv("")).toThrow(FileError);
    expect(() => readHevyCsv(HEAD)).toThrow(/no workouts/);
  });
});
