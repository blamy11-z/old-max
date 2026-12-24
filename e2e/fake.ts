import type { Page, Route } from "@playwright/test";
import { demoLog } from "../src/core/demo.ts";

const log = demoLog();
/** Walt's log the way Hevy sends it, with the notes Old Max has to throw away. */
export const raw = log.map((w) => ({
  id: w.id, title: w.title, description: "private note", start_time: new Date(w.t).toISOString(), end_time: new Date(w.t + 3_600_000).toISOString(), updated_at: new Date(w.t).toISOString(),
  exercises: w.entries.map((e, index) => ({ index, title: e.title, notes: "private note", exercise_template_id: e.ex, sets: e.sets.map((s, i) => ({ index: i, type: s.kind, weight_kg: s.kg, reps: s.reps, rpe: s.rpe })) })),
})).reverse();

/** Kinds and equipment as the real list has them. Push-ups and planks come with no weight at all. */
const BARE = [["pushup", "Push Up", "reps_only", "none"], ["plank", "Plank", "duration", "none"]] as const;
const templates = [
  ...[...new Map(log.flatMap((w) => w.entries.map((e) => [e.ex, e.title]))).entries()].map(([id, title]) => ({ id, title, type: "weight_reps", primary_muscle_group: "chest", secondary_muscle_groups: [], equipment: /barbell/i.test(title) ? "barbell" : /dumbbell/i.test(title) ? "dumbbell" : "machine", is_custom: false })),
  ...BARE.map(([id, title, type, equipment]) => ({ id, title, type, primary_muscle_group: "chest", secondary_muscle_groups: [], equipment, is_custom: false })),
];
/** A workout with nothing to count, the way Hevy sends one. */
export const bare = { ...raw[0]!, id: "bare", exercises: BARE.map(([id, title], index) => ({ index, title, notes: "", exercise_template_id: id, superset_id: null, sets: [{ index: 0, type: "normal", weight_kg: null, reps: id === "plank" ? null : 20, distance_meters: null, duration_seconds: id === "plank" ? 60 : null, rpe: null, custom_metric: null }] })) } as unknown as (typeof raw)[number];

export interface Hevy { who: { id: string; name: string }; list: typeof raw; events: unknown[]; fail?: (path: string) => number | undefined; asked: string[] }
export async function hevy(page: Page, over: Partial<Hevy> = {}): Promise<Hevy> {
  const h: Hevy = { who: { id: "walt", name: "Walt" }, list: raw, events: [], asked: [], ...over };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://api.hevyapp.com/**", async (r: Route) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const u = new URL(r.request().url()), p = u.pathname, n = Number(u.searchParams.get("page") ?? 1), size = Number(u.searchParams.get("pageSize") ?? 5);
    h.asked.push(p);
    const bad = h.fail?.(p);
    if (bad) return r.fulfill({ status: bad, headers: cors, body: "" });
    const json = (body: unknown) => r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (!r.request().headers().authorization?.startsWith("Bearer access-")) return r.fulfill({ status: 401, headers: cors, body: "" });
    if (p === "/v1/user/info") return json({ data: { id: h.who.id, username: h.who.id, name: h.who.name, weight_unit: "lbs" } });
    if (p === "/v1/workouts/count") return json({ workout_count: h.list.length });
    if (p === "/v1/workouts/events") return json({ page: n, page_count: 1, events: h.events });
    if (p === "/v1/exercise_templates") return json({ page: 1, page_count: 1, exercise_templates: templates });
    if (p === "/v1/workouts") return json({ page: n, page_count: Math.ceil(h.list.length / size), workouts: h.list.slice((n - 1) * size, n * size) });
    return r.fulfill({ status: 404, headers: cors, body: "" });
  });
  return h;
}
