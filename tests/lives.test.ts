import { describe, expect, it } from "vitest";
import { chapters } from "../src/core/chapters.ts";
import { demoLog } from "../src/core/demo.ts";
import { biography, buildLifts, coolDays, isOld, median, single, stories, wayUp } from "../src/core/lives.ts";
import type { Workout } from "../src/core/types.ts";
import { standing } from "../src/words.ts";
import { followable, gearOf, inUnit, plates, span, toKg } from "../src/core/units.ts";

const DAY = 86_400_000, T0 = new Date(2026, 0, 5, 18).getTime();
/** day(3, [135, 5], [185, 1]) is a bench session three days in. */
const day = (d: number, ...sets: [number, number][]): Workout => ({
  id: `w${d}`, title: "", t: T0 + d * DAY,
  entries: [{ ex: "bench", title: "Bench Press (Barbell)", sets: sets.map(([lb, reps]) => ({ kg: toKg(lb, "lb"), reps, kind: "normal", rpe: null })) }],
});
const lift = (...days: Workout[]) => buildLifts(days, "lb")[0]!;

describe("a weight's life", () => {
  const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [115, 5], [135, 1]), day(14, [135, 2], [145, 1]), day(21, [135, 5], [155, 1]));

  it("finds the days a weight was the heaviest ever", () => {
    expect(l.reigns.map((r) => [r.w, r.from, r.until])).toEqual([[95, 0, 1], [115, 1, 2], [135, 2, 3], [145, 3, 4], [155, 4, null]]);
  });
  it("does not call the first two days an old max: that is finding a starting weight", () => {
    expect(l.reigns.map((r) => r.start)).toEqual([true, true, false, false, false]);
    expect(isOld(l.reigns[0]!, 4)).toBe(false);
    expect(isOld(l.reigns[2]!, 4)).toBe(true);
    expect(isOld(l.reigns[4]!, 4)).toBe(false);
  });
  it("puts the right day next to a lighter set", () => {
    const [first, top] = wayUp(l);
    expect(first!.set).toMatchObject({ w: 135, reps: 5, role: "way" });
    expect(first!.max).toMatchObject({ w: 135, reps: 1, from: 2 });
    expect(top!.set.role).toBe("top");
  });
  it("keeps apart a weight that is only used after the heavy set", () => {
    const b = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [135, 1]), day(14, [145, 1], [135, 3]));
    expect(biography(b, 135)).toMatchObject({ cooled: null, passed: false, backed: T0 + 14 * DAY });
    expect(biography(l, 135)).toMatchObject({ cooled: null, passed: true });
  });
  it("does not know the future: a day only sees maxes up to itself", () => {
    expect(wayUp(l, 2).at(-1)!.max!.w).toBe(135);
    expect(isOld(wayUp(l, 2).at(-1)!.max, 2)).toBe(false);
  });
  it("calls it a warm-up when a heavier set follows and it is under 80% of the best", () => {
    expect(coolDays(l)).toEqual([]); // 135 before 145 and 155 is still a work set
    const later = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [135, 1]), day(14, [135, 2], [145, 1]), day(28, [135, 5], [175, 1]));
    expect(coolDays(later)).toEqual([21]);
    expect(biography(l, 135)).toMatchObject({ days: 3, reps: 8, most: { reps: 5 }, last: { reps: 5, role: "way" } });
    expect(biography(l, 200)).toBeNull();
  });
  it("tells a back-off set from one that comes before the heavy set", () => {
    const b = lift(day(0, [95, 5]), day(2, [100, 5]), day(4, [135, 3], [185, 1], [135, 8]));
    expect(b.sessions[2]!.sets.map((s) => s.role)).toEqual(["way", "top", "back"]);
  });
  it("measures a weight against the last twelve weeks, so time off warms it up again", () => {
    const b = lift(day(0, [185, 1]), day(100, [135, 1]));
    expect(b.sessions[0]!.best).toBeCloseTo(185);
    expect(b.sessions[1]!.sets[0]!.heat).toBeCloseTo(1);
  });
  it("caps the single estimate at twelve reps", () => {
    expect(single(100, 1)).toBe(100);
    expect(single(100, 30)).toBe(single(100, 12));
  });
});

describe("what counts as a lift", () => {
  const one = (title: string, type = "weight_reps") => buildLifts([{ ...day(0, [50, 5]), entries: [{ ...day(0, [50, 5]).entries[0]!, title }] }], "lb", { bench: { type, equipment: "" } });
  it("skips assisted work, time and distance", () => {
    expect(one("Pull Up (Assisted)")).toHaveLength(0);
    expect(one("Farmers Walk", "weight_distance")).toHaveLength(0);
    expect(one("Squat (Barbell)")).toHaveLength(1);
  });
  it("skips empty sets and empty logs", () => {
    expect(buildLifts([day(0, [0, 10])], "lb")).toHaveLength(0);
    expect(buildLifts([], "lb")).toEqual([]);
    expect(stories([])).toEqual([]);
    expect(median([])).toBeNull();
  });
  it("adds up an exercise that was logged twice in one workout", () => {
    const w = day(0, [95, 5]);
    w.entries.push(day(0, [115, 3]).entries[0]!);
    expect(buildLifts([w], "lb")[0]!.sessions).toHaveLength(1);
    expect(buildLifts([w], "lb")[0]!.sessions[0]!.top).toBe(115);
  });
});

describe("the story a log opens with", () => {
  it("takes the max that lasted over a heavier one that was a stop on the way", () => {
    const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [135, 1]), day(30, [185, 1]), day(33, [225, 1]), day(60, [245, 1]), day(70, [135, 3], [185, 3], [250, 1]));
    expect(stories([l])[0]).toMatchObject({ rank: 3, reign: { w: 135 } });
  });
});

describe("equipment from a title", () => {
  it("reads the words Hevy uses in an export", () => {
    const g = (t: string) => gearOf(t);
    expect(["Bench Press (Barbell)", "EZ Bar Biceps Curl", "T Bar Row", "Panca Piana (Bilanciere)"].map(g)).toEqual(Array(4).fill("barbell"));
    expect(["Seated Cable Row - Bar Grip", "Cable Crunch", "Lat Pulldown (Macchina)", "Bacak Presi (Makine)", "Squat (Smith Machine)"].map(g)).toEqual(Array(5).fill("stack"));
    expect(["Dumbbell Row", "Hammer Curl (Dambıl)", "Curl (Manubrio)"].map(g)).toEqual(Array(3).fill("dumbbell"));
    expect(g("Goblet Squat")).toBe("other");
  });
  it("leaves out lifts where less weight is harder", () => {
    expect(followable("Pull Up (Assisted)")).toBe(false);
    expect(followable("Barfiks (Destekli)")).toBe(false);
    // The kinds Hevy really sends, and the ones its docs give to people's own exercises.
    for (const type of ["weight_reps", "bodyweight_weighted", "bodyweight_reps", "reps_only"]) expect(followable("Pull Up", { type, equipment: "none" })).toBe(true);
    for (const type of ["bodyweight_assisted", "bodyweight_assisted_reps", "duration", "distance_duration", "short_distance_weight", "steps_duration", "weight_duration"]) expect(followable("Pull Up", { type, equipment: "none" })).toBe(false);
    expect(gearOf("Pull Up (Weighted)", { type: "bodyweight_weighted", equipment: "machine" })).toBe("other"); // a belt, not a stack
    expect(gearOf("Deadlift (Band)", { type: "weight_reps", equipment: "resistance_band" })).toBe("other");
    expect(gearOf("Rack Pull", { type: "weight_reps", equipment: "barbell" })).toBe("barbell");
    expect(gearOf("Deadlift", { type: "weight_reps", equipment: "none" })).toBe("barbell");
  });
});

describe("chapters", () => {
  it("says it once when an old max first becomes a warm-up", () => {
    const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [135, 1]), day(14, [135, 1], [145, 1]), day(21, [135, 3], [175, 1]), day(28, [135, 3], [175, 1]));
    expect(chapters(l, 3).some((c) => c.kind === "cooled")).toBe(false);
    expect(chapters(l, 4).find((c) => c.kind === "cooled")).toMatchObject({ w: 135, days: 14, next: 175 });
    expect(chapters(l, 5).some((c) => c.kind === "cooled")).toBe(false);
  });
  it("says nothing on an ordinary day", () => {
    const l = lift(...[0, 3, 7, 10].map((d) => day(d, [95, 5], [135, 3])));
    expect(chapters(l, 3)).toEqual([]);
  });
});

describe("pounds, plates and dates", () => {
  it("reads kilograms back as the pounds on the plates", () => {
    expect(inUnit(83.91, "lb")).toBe(185);
    expect(inUnit(83.9146, "lb")).toBe(185);
    expect(inUnit(100, "kg")).toBe(100);
  });
  it("loads a bar", () => {
    expect(plates(185, "lb")).toEqual({ bar: 45, side: [45, 25], rest: 0 });
    expect(plates(245, "lb").side).toEqual([45, 45, 10]);
    expect(plates(142.5, "kg").side).toEqual([25, 25, 10, 1.25]);
    expect(plates(30, "lb")).toEqual({ bar: 30, side: [], rest: 0 });
  });
  it("says a span the way people do", () => {
    expect([1, 11, 30, 200, 760, 1096].map(span)).toEqual(["1 day", "11 days", "4 weeks", "7 months", "2 years", "3 years"]);
  });
});

describe("the sample log", () => {
  it("is the same every time and ends with five old maxes on the bench", () => {
    const l = buildLifts(demoLog(), "lb").find((x) => x.ex === "bench")!;
    const i = l.sessions.length - 1;
    const old = wayUp(l).filter((s) => s.set.role === "way" && isOld(s.max, i)).map((s) => s.set.w);
    expect(old).toEqual([95, 135, 185, 225]);
    expect(l.sessions[i]!.top).toBe(245);
  });
});

describe("what a weight is today", () => {
  const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [115, 5], [135, 1]), day(14, [155, 1]), day(400, [185, 5], [225, 1]), day(403, [135, 5], [225, 2]));
  it("a weight nobody touched for half a year is only light, and its date has a year", () => {
    expect(standing(l, 115, 5)).toMatchObject({ word: "light now", note: "last lifted Jan 12, 2026" });
  });
  it("a weight from this week is a warm-up, with the reps", () => {
    expect(standing(l, 135, 5)).toMatchObject({ word: "your warm-up", note: "5 reps in the first set" });
    expect(standing(l, 185, 5).note).toBe("last lifted Feb 9");
  });
  it("a weight that was not lifted yet is too heavy", () => {
    expect(standing(l, 225, 2).word).toBe("too heavy");
  });
});
