import { afterEach, describe, expect, it } from "vitest";
import { demoLog } from "../src/core/demo.ts";
import { buildLifts, type Lift, setWarmLine, WARM, biography } from "../src/core/lives.ts";
import { change, judge, meetings, neighbors, warmUp } from "../src/core/rack.ts";
import type { Workout } from "../src/core/types.ts";
import { across, loadable, nextLoad, plates, setKit, toKg } from "../src/core/units.ts";
import { worth } from "../src/words.ts";

const T0 = Date.UTC(2026, 0, 5, 18), DAY = 86_400_000;
const day = (n: number, ...sets: [number, number][]): Workout => ({ id: `d${n}`, title: "Push", t: T0 + n * DAY, entries: [{ ex: "bench", title: "Bench Press (Barbell)", sets: sets.map(([w, reps]) => ({ kg: toKg(w, "lb"), reps, kind: "normal", rpe: null })) }] });
const lift = (...d: Workout[]): Lift => buildLifts(d, "lb")[0]!;
afterEach(() => { setKit("lb", null); setKit("kg", null); setWarmLine(WARM); });

describe("the way up", () => {
  const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [95, 8], [115, 5], [135, 5]), day(14, [95, 5], [125, 3], [155, 3], [135, 8]), day(21, [45, 10], [185, 1]));
  it("copies the warm-up of the last day at that weight", () => {
    expect(warmUp(l, 155, "lb")).toMatchObject({ from: { t: T0 + 14 * DAY, top: 155 }, rungs: [{ w: 95, reps: 5 }, { w: 125, reps: 3 }] });
    expect(warmUp(l, 135, "lb").from).toEqual({ t: T0 + 7 * DAY, top: 135 });
  });
  it("takes the nearest day when the weight is new, and never goes past the weight", () => {
    const w = warmUp(l, 165, "lb");
    expect(w.from!.top).toBe(155);
    expect(w.rungs.every((r) => r.w < 165)).toBe(true);
  });
  it("calls a step that is still your max your max, not a weight you passed", () => {
    const step = warmUp(lift(day(0, [95, 8]), day(3, [100, 8]), day(7, [135, 5]), day(14, [130, 8])), 170, "lb").rungs.find((r) => r.w === 135)!;
    expect(step).toMatchObject({ max: { w: 135, until: null }, past: null });
  });
  it("says so when there is nothing to copy", () => {
    const w = warmUp(lift(day(0, [185, 1]), day(3, [185, 1])), 185, "lb");
    expect(w.from).toBeNull();
    expect(w.rungs.map((r) => r.w)).toEqual([45, 85, 115, 145, 165]); // the fewest plates near 45, 65, 80 and 90%
    expect(w.rungs.every((r, i, a) => !i || r.w > a[i - 1]!.w)).toBe(true);
    expect(warmUp(l, 45, "lb").rungs).toEqual([]);
  });
  it("copies a warm-up of a single step too, but not a set that was nearly as heavy", () => {
    const one = lift(day(0, [50, 10], [80, 5]), day(3, [50, 10], [80, 5]), day(6, [50, 10], [80, 5]));
    expect(warmUp(one, 80, "lb")).toMatchObject({ from: { t: T0 + 6 * DAY, top: 80 }, rungs: [{ w: 50, reps: 10 }] });
    const near = lift(day(0, [95, 5], [100, 5]), day(3, [95, 5], [100, 5]));
    expect(warmUp(near, 100, "lb").from).toBeNull();
    const both = lift(day(0, [65, 5], [85, 3], [100, 5]), day(3, [65, 5], [100, 5]));
    expect(warmUp(both, 100, "lb").from!.t).toBe(T0); // at the same weight the fuller warm-up wins
  });
  it("steps on your old maxes when it has to make the way itself", () => {
    const flat = lift(...[95, 115, 135, 155, 175, 185, 205].map((w, i) => day(i * 7, [w, 5])));
    const w = warmUp(flat, 205, "lb");
    expect(w.from).toBeNull();
    expect(w.rungs.map((r) => [r.w, r.max?.w ?? null])).toEqual([[45, null], [95, null], [135, 135], [155, 155], [185, 185]]);
  });
  it("asks for two easy sets, not five, on a machine", () => {
    const curl = buildLifts([0, 3, 6].map((n) => ({ ...day(n), entries: [{ ex: "curl", title: "Leg Curl (Machine)", sets: [{ kg: toKg(100, "lb"), reps: 8, kind: "normal" as const, rpe: null }] }] })), "lb")[0]!;
    expect(warmUp(curl, 100, "lb")).toMatchObject({ from: null, rungs: [{ w: 50, reps: 10 }, { w: 75, reps: 5 }] });
  });
  it("dates the steps that were a max once", () => {
    const w = warmUp(l, 155, "lb");
    expect(w.rungs.map((r) => r.max?.w ?? null)).toEqual([null, null]); // 95 is where the lifter started, 125 was never the top
    expect(w.rungs.map((r) => r.past)).toEqual([null, T0 + 7 * DAY]); // but until the 135 day nothing as heavy as 125 had moved
    const bench = buildLifts(demoLog(), "lb").find((x) => x.ex === "bench")!;
    expect(warmUp(bench, 245, "lb").rungs.some((r) => r.max)).toBe(true);
  });
  it("gives steps that can be loaded, for every lift of the sample at every weight", () => {
    for (const x of buildLifts(demoLog(), "lb")) for (let w = 10; w <= 500; w += 5) {
      const r = warmUp(x, w, "lb");
      expect(r.rungs.every((s, i, a) => s.w > 0 && s.w < w && s.reps > 0 && (!i || s.w > a[i - 1]!.w))).toBe(true);
    }
  });
});

describe("the set just done", () => {
  const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [135, 3]), day(14, [135, 5], [145, 1]), day(21, [135, 4]));
  it("stands against every set at the same weight", () => {
    expect(judge(l, 135, 6).verdict).toEqual({ kind: "most", prev: 5, t: T0 + 14 * DAY });
    expect(judge(l, 135, 5).verdict).toMatchObject({ kind: "tie" });
    expect(judge(l, 135, 2).verdict).toMatchObject({ kind: "short", by: 3, most: 5 });
    expect(judge(l, 155, 1).verdict).toEqual({ kind: "max", prev: 145 });
    expect(judge(l, 125, 5).verdict).toEqual({ kind: "first" });
  });
  it("remembers the last days with a weight and its neighbors", () => {
    expect(meetings(l, 135).map((m) => [(m.t - T0) / DAY, m.sets.map((s) => s.reps)])).toEqual([[21, [4]], [14, [5]], [7, [3]]]);
    expect(neighbors(l, 125)).toEqual({ below: 115, above: 135 });
    expect(neighbors(l, 500)).toEqual({ below: 145, above: null });
  });
});

describe("your own gym", () => {
  const l = lift(day(0, [95, 5]), day(3, [115, 5]), day(7, [95, 8], [135, 8], [185, 3], [225, 1]));
  it("moves a copied step to a load your plates can make, and says it did", () => {
    expect(warmUp(l, 225, "lb")).toMatchObject({ fitted: false, rungs: [{ w: 95 }, { w: 135 }, { w: 185 }] });
    setKit("lb", { bar: 45, plates: [45] });
    expect(warmUp(l, 225, "lb")).toMatchObject({ fitted: true, from: { top: 225 }, rungs: [{ w: 135, reps: 8 }] });
    for (const k of [{ bar: 33, plates: [45, 25, 10, 5, 2.5] }, { bar: 55, plates: [45, 10] }]) {
      setKit("lb", k);
      const { rungs } = warmUp(l, 225, "lb");
      expect(rungs.length).toBeGreaterThan(0);
      expect(rungs.every((r, i) => plates(r.w, "lb").rest === 0 && r.w >= k.bar && r.w < 225 && (!i || r.w > rungs[i - 1]!.w))).toBe(true);
    }
  });
  it("goes up and down only by loads that exist", () => {
    setKit("lb", { bar: 45, plates: [45, 25, 10, 5] });
    expect([nextLoad(245, "lb", "barbell", 1), nextLoad(245, "lb", "barbell", -1), nextLoad(247, "lb", "barbell", 1)]).toEqual([255, 235, 255]);
    setKit("lb", { bar: 33, plates: [45, 10] });
    let w = 33;
    for (let i = 0; i < 40; i++) { const up = nextLoad(w, "lb", "barbell", 1); expect(up).toBeGreaterThan(w); expect(plates(up, "lb").rest).toBe(0); expect(nextLoad(up, "lb", "barbell", -1)).toBe(w); w = up; }
  });
  it("stops at the empty bar", () => {
    expect(nextLoad(45, "lb", "barbell", -1)).toBe(45);
    expect(nextLoad(50, "lb", "barbell", -1)).toBe(45);
    expect(nextLoad(30, "lb", "barbell", 1)).toBe(45);
    expect(nextLoad(30, "lb", "barbell", -1)).toBe(30);
  });
  it("goes by five pounds on dumbbells and machines", () => {
    expect([nextLoad(50, "lb", "dumbbell", 1), nextLoad(52, "lb", "stack", -1), nextLoad(5, "lb", "dumbbell", -1), nextLoad(20, "kg", "stack", 1)]).toEqual([55, 50, 5, 22.5]);
  });
  it("finds a pile even when the biggest plate first would get stuck", () => {
    setKit("lb", { bar: 45, plates: [35, 25] });
    expect(plates(145, "lb")).toEqual({ bar: 45, side: [25, 25], rest: 0 });
    expect(plates(150, "lb")).toMatchObject({ side: [25, 25], rest: 5 });
    expect(loadable(150, "lb", "barbell")).toBe(145);
    expect(loadable(160, "lb", "barbell")).toBe(165);
  });
  it("counts with another bar, and knows the lightest thing it can load", () => {
    setKit("lb", { bar: 35, plates: [45, 25, 10, 5] });
    expect(plates(125, "lb")).toEqual({ bar: 35, side: [45], rest: 0 });
    expect(loadable(20, "lb", "barbell")).toBe(35);
    setKit("kg", { bar: 15, plates: [10, 2.5, 0.25] });
    expect(plates(40.5, "kg")).toEqual({ bar: 15, side: [10, 2.5, 0.25], rest: 0 });
  });
  it("agrees with the closest load for every weight", () => {
    for (const p of [[45, 35, 25, 10, 5, 2.5], [45, 25], [35, 10], [25, 5]]) {
      setKit("lb", { bar: 45, plates: p });
      for (let w = 45; w <= 400; w += 2.5) expect(plates(loadable(w, "lb", "barbell"), "lb").rest).toBe(0);
    }
  });
  it("says what to take off and put on", () => {
    expect(change([25], [45])).toEqual({ off: [25], on: [45] });
    expect(change([45, 25], [45, 45, 10])).toEqual({ off: [25], on: [45, 10] });
  });
  it("moves the first warm-up when the line moves", () => {
    const bench = buildLifts(demoLog(), "lb").find((x) => x.ex === "bench")!, at = (s: number) => { setWarmLine(s); return biography(bench, 185)!.cooled; };
    expect(at(0.9)!).toBeLessThan(at(0.8)!);
    expect(at(0.6)).toBeNull();
  });
});

describe("the same weight in the other unit", () => {
  it("lands on what the plates can make, and comes back", () => {
    expect(across(185, "lb", "kg", "barbell")).toBe(85);
    expect(across(85, "kg", "lb", "barbell")).toBe(185);
    expect(across(100, "kg", "kg", "barbell")).toBe(100);
    expect(across(50, "lb", "kg", "dumbbell")).toBe(22.5);
  });
});

describe("what today's set is worth", () => {
  it("says which of the two numbers is the good news", () => {
    expect(worth(247.5, 246.2, 3)).toBe("Today's set is worth about 248 for one rep, up from 246.");
    expect(worth(246.4, 246.2, 3)).toBe("Today's set is worth about 246 for one rep, level with your best now.");
    expect(worth(232.5, 246.2, 2)).toBe("Today's set is worth about 233 for one rep. Your best now is about 246.");
    expect(worth(225, 246.2, 1)).toBe("Your last twelve weeks point to about 246 for one rep.");
  });
});
