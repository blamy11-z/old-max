import { describe, expect, it } from "vitest";
import { HevyDown, type Log, type Net, NotAllowed, type Progress, SignedOut, sync } from "../src/hevy/api.ts";

const NOW = Date.parse("2026-12-22T23:00:00Z");
const raw = (n: number, lb = 135) => ({
  id: `w${n}`, title: `Day ${n}`, description: "felt heavy, slept badly", start_time: new Date(NOW - (100 - n) * 86_400_000).toISOString(),
  exercises: [{ title: "Bench Press (Barbell)", exercise_template_id: "79D0BB3A", notes: "private note", sets: [{ index: 0, type: "normal", weight_kg: lb * 0.45359237, reps: 5, rpe: null }] }],
});

/** Hevy, as its documentation describes it. */
function fake(workouts: ReturnType<typeof raw>[], opt: { id?: string; events?: unknown[]; fail?: (path: string, n: number) => number | "offline" | undefined } = {}) {
  const asked: string[] = [], slept: number[] = [];
  const net: Net = {
    now: () => NOW, token: async () => "t", sleep: async (ms) => void slept.push(ms),
    fetch: (async (url: string, init: RequestInit) => {
      const u = new URL(url), page = Number(u.searchParams.get("page") ?? 1), size = Number(u.searchParams.get("pageSize") ?? 10);
      asked.push(u.pathname + "?" + page);
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer t");
      const bad = opt.fail?.(u.pathname, asked.length);
      if (bad === "offline") throw new TypeError("Failed to fetch");
      if (bad) return new Response(null, { status: bad });
      const cut = <T>(all: T[]) => all.slice((page - 1) * size, page * size), count = (all: unknown[]) => Math.ceil(all.length / size) || 1;
      const body: Record<string, unknown> = {
        "/v1/workouts": { page, page_count: count(workouts), workouts: cut([...workouts].reverse()) },
        "/v1/workouts/count": { workout_count: workouts.length },
        "/v1/workouts/events": { page, page_count: count(opt.events ?? []), events: cut(opt.events ?? []) },
        "/v1/exercise_templates": { page, page_count: 1, exercise_templates: [{ id: "79D0BB3A", type: "weight_reps", equipment: "barbell" }, { id: "OTHER", type: "duration", equipment: "none" }] },
        "/v1/user/info": { data: { id: opt.id ?? "walt", name: "Walt", weight_unit: "lbs" } },
      };
      expect(size).toBeLessThanOrEqual(u.pathname.includes("templates") ? 100 : 10);
      return Response.json(body[u.pathname]);
    }) as typeof fetch,
  };
  return { net, asked, slept };
}
const old = (workouts: Log["workouts"]): Log => ({ source: "hevy", owner: "walt", name: "Walt", unit: "lb", workouts, templates: { "79D0BB3A": { type: "weight_reps", equipment: "barbell" } }, synced: NOW - 86_400_000 });

describe("reading a log from Hevy", () => {
  it("reads every page once, oldest first, and reports how far it got", async () => {
    const h = fake(Array.from({ length: 47 }, (_, i) => raw(i + 1))), seen: Progress[] = [];
    const log = await sync(h.net, null, (p) => seen.push(p));
    expect(log.workouts.map((w) => w.id)).toEqual(Array.from({ length: 47 }, (_, i) => `w${i + 1}`));
    expect(h.asked.filter((a) => a.startsWith("/v1/workouts?"))).toHaveLength(5);
    expect(seen.at(-1)).toEqual({ done: 47, total: 47, share: 1 });
    expect(log).toMatchObject({ unit: "lb", name: "Walt", synced: NOW });
    expect(Object.keys(log.templates)).toEqual(["79D0BB3A"]);
  });
  it("drops notes and descriptions before anything is kept", async () => {
    const log = await sync(fake([raw(1)]).net, null);
    expect(JSON.stringify(log)).not.toMatch(/private note|slept badly/);
  });
  it("picks up a workout saved while the pages were being read", async () => {
    const log = await sync(fake([raw(1)], { events: [{ type: "updated", workout: raw(2, 245) }] }).net, null);
    expect(log.workouts.map((w) => w.id)).toEqual(["w1", "w2"]);
  });
  it("asks only for changes the next time", async () => {
    const first = await sync(fake([raw(1), raw(2), raw(3)]).net, null);
    const h = fake([], { events: [{ type: "updated", workout: raw(3, 225) }, { type: "deleted", id: "w1" }, { type: "updated", workout: raw(3, 185) }] });
    const log = await sync(h.net, old(first.workouts));
    expect(log.workouts.map((w) => w.id)).toEqual(["w2", "w3"]);
    expect(log.workouts[1]!.entries[0]!.sets[0]!.kg).toBeCloseTo(225 * 0.45359237);
    expect(h.asked.some((a) => a.startsWith("/v1/workouts?"))).toBe(false);
  });
  it("never adds to somebody else's log on a shared browser", async () => {
    const first = await sync(fake([raw(1), raw(2)]).net, null);
    const h = fake([raw(9)], { id: "doreen" });
    const told: [string, string[]][] = [];
    const log = await sync(h.net, old(first.workouts), undefined, async (owner) => void told.push([owner, [...h.asked]]));
    expect(log).toMatchObject({ owner: "doreen" });
    expect(log.workouts.map((w) => w.id)).toEqual(["w9"]);
    expect(told).toEqual([["doreen", ["/v1/user/info?1"]]]); // before any workout is asked for
  });
  it("still counts when Hevy won't say how many workouts there are", async () => {
    const h = fake(Array.from({ length: 12 }, (_, i) => raw(i + 1)), { fail: (p) => (p.endsWith("/count") ? 404 : undefined) }), seen: Progress[] = [];
    await sync(h.net, null, (p) => seen.push(p));
    expect(seen.at(-1)).toEqual({ done: 12, total: 0, share: 1 });
  });
  it("starts from nothing on an account without workouts", async () => {
    expect((await sync(fake([]).net, null)).workouts).toEqual([]);
  });
});

describe("when Hevy says no", () => {
  it("waits a minute on 429 and goes on", async () => {
    const waits: (number | undefined)[] = [];
    let busy = 2;
    const h = fake([raw(1)], { fail: (p) => (p === "/v1/workouts" && busy-- > 0 ? 429 : undefined) });
    expect((await sync(h.net, null, (p) => waits.push(p.wait))).workouts).toHaveLength(1);
    expect(h.slept).toEqual([60_000, 60_000]);
    expect(waits.slice(0, 2)).toEqual([60, 60]);
  });
  it("gives up after a while instead of knocking for ever", async () => {
    const h = fake([raw(1)], { fail: () => 429 });
    await expect(sync(h.net, null)).rejects.toThrow(HevyDown);
    expect(h.asked.length).toBeLessThan(12);
  });
  it("tells a lost sign-in from a missing permission and from no connection", async () => {
    await expect(sync(fake([], { fail: () => 401 }).net, null)).rejects.toThrow(SignedOut);
    await expect(sync(fake([], { fail: () => 403 }).net, null)).rejects.toThrow(NotAllowed);
    await expect(sync(fake([], { fail: () => "offline" }).net, null)).rejects.toThrow(HevyDown);
  });
  it("tries again when one page breaks", async () => {
    const h = fake([raw(1)], { fail: (_, n) => (n === 1 ? 502 : undefined) });
    expect((await sync(h.net, null)).workouts).toHaveLength(1);
  });
  it("still works when only the exercise list is refused", async () => {
    const h = fake([raw(1)], { fail: (p) => (p.includes("templates") ? 403 : undefined) });
    expect((await sync(h.net, null)).workouts).toHaveLength(1);
  });
});
