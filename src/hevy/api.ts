import type { SetKind, Templates, Unit, Workout } from "../core/types.ts";

const API = "https://api.hevyapp.com";
const PAGE = 10;
const LANES = 4;
/** Hevy counts requests in five-minute windows and doesn't say when one ends, so we knock once a minute. */
const PAUSE = 60;
const KNOCKS = 7;
/** Past this many changes it is quicker to read the whole log again. */
const MANY_EVENTS = 40;

export interface Log {
  source: "hevy" | "file" | "sample";
  /** Hevy's id of the person the log belongs to. Empty for a file. */
  owner: string;
  name: string;
  unit: Unit;
  workouts: Workout[];
  templates: Templates;
  /** When we last asked Hevy, milliseconds. */
  synced: number;
}

export interface Net {
  fetch: typeof fetch;
  token: () => Promise<string>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}
export interface Progress {
  /** Workouts read so far. */
  done: number;
  /** Workouts in the account, 0 until Hevy has said. */
  total: number;
  /** How far along the reading is, 0 to 1. */
  share: number;
  /** Seconds until the next try, when Hevy asked us to slow down. */
  wait?: number;
}

export class SignedOut extends Error {}
export class NotAllowed extends Error {}
export class HevyDown extends Error {}

async function get<T>(net: Net, path: string, note?: (wait: number) => void, patient = true): Promise<T> {
  let retried = patient ? 0 : 2, waited = patient ? 0 : KNOCKS;
  for (;;) {
    let r: Response;
    try {
      r = await net.fetch(API + path, { headers: { authorization: `Bearer ${await net.token()}`, accept: "application/json" } });
    } catch (e) {
      if (e instanceof SignedOut || e instanceof HevyDown) throw e;
      if (retried++ < 2) { await net.sleep(800 * retried); continue; }
      throw new HevyDown("no answer");
    }
    if (r.ok) return (await r.json()) as T;
    if (r.status === 429 && waited++ < KNOCKS) { note?.(PAUSE); await net.sleep(PAUSE * 1000); continue; }
    if (r.status === 401) throw new SignedOut("401");
    if (r.status === 403) throw new NotAllowed(path);
    if (r.status >= 500 && retried++ < 2) { await net.sleep(800 * retried); continue; }
    throw new HevyDown(String(r.status));
  }
}

interface RawSet { type?: string; weight_kg?: number | null; reps?: number | null; rpe?: number | null }
interface RawWorkout { id: string; title?: string; start_time: string; exercises?: { title?: string; exercise_template_id: string; sets?: RawSet[] }[] }
interface Paged { page_count?: number }

/** Keeps weights, reps, dates and names. Notes, photos and descriptions are dropped before anything is stored. */
export function slim(w: RawWorkout): Workout | null {
  const t = Date.parse(w.start_time);
  if (!w.id || !Number.isFinite(t)) return null;
  return {
    id: w.id, title: w.title ?? "", t,
    entries: (w.exercises ?? []).map((e) => ({
      ex: e.exercise_template_id, title: e.title || "Unnamed exercise",
      sets: (e.sets ?? []).map((s) => ({
        kg: s.weight_kg ?? 0, reps: s.reps ?? 0, rpe: s.rpe ?? null,
        kind: (["warmup", "failure", "dropset"].includes(s.type ?? "") ? s.type : "normal") as SetKind,
      })),
    })),
  };
}

/** Page one says how many pages there are; the rest come a few at a time. */
async function pages<T extends Paged>(net: Net, path: (page: number) => string, take: (d: T) => void, say?: (share: number, wait?: number) => void, limit = Infinity): Promise<number> {
  const first = await get<T>(net, path(1), (wait) => say?.(0, wait));
  const total = Math.max(1, first.page_count ?? 1);
  take(first);
  if (total > limit) return total;
  let next = 2, done = 1;
  say?.(done / total);
  await Promise.all(Array.from({ length: Math.min(LANES, total - 1) }, async () => {
    while (next <= total) {
      take(await get<T>(net, path(next++), (wait) => say?.(done / total, wait)));
      say?.(++done / total);
    }
  }));
  return total;
}

async function everyWorkout(net: Net, say?: (p: Progress) => void): Promise<Map<string, Workout>> {
  const by = new Map<string, Workout>();
  let total = 0;
  if (say) void get<{ workout_count?: number }>(net, "/v1/workouts/count", undefined, false).then((d) => { total = d.workout_count ?? 0; }, () => { /* then the page says how many it has so far */ });
  await pages<Paged & { workouts?: RawWorkout[] }>(net, (p) => `/v1/workouts?page=${p}&pageSize=${PAGE}`, (d) => {
    for (const raw of d.workouts ?? []) { const w = slim(raw); if (w) by.set(w.id, w); }
  }, (share, wait) => say?.({ done: by.size, total: total && Math.max(total, by.size), share, ...(wait ? { wait } : {}) }));
  return by;
}

/** Applies what changed since a moment. Returns false when there is too much of it. */
async function changes(net: Net, by: Map<string, Workout>, since: number): Promise<boolean> {
  const events: ({ type: "updated"; workout: RawWorkout } | { type: "deleted"; id: string })[][] = [];
  const total = await pages<Paged & { page?: number; events?: (typeof events)[number] }>(
    net, (p) => `/v1/workouts/events?page=${p}&pageSize=${PAGE}&since=${encodeURIComponent(new Date(since).toISOString())}`,
    (d) => { events[(d.page ?? events.length + 1) - 1] = d.events ?? []; }, undefined, MANY_EVENTS,
  );
  if (total > MANY_EVENTS) return false;
  // Newest first, so walk backwards and let the latest word win.
  for (const e of events.flat().reverse()) {
    if (e.type === "deleted") by.delete(e.id);
    else { const w = slim(e.workout); if (w) by.set(w.id, w); }
  }
  return true;
}

async function templates(net: Net): Promise<Templates> {
  const out: Templates = {};
  await pages<Paged & { exercise_templates?: { id: string; type: string; equipment: string }[] }>(net, (p) => `/v1/exercise_templates?page=${p}&pageSize=100`, (d) => {
    for (const t of d.exercise_templates ?? []) out[t.id] = { type: t.type ?? "", equipment: t.equipment ?? "" };
  });
  return out;
}

const MINUTE = 60_000;
/** `whose` hears who is signed in before a single workout is read, so the page can drop a log that belongs to somebody else. */
export async function sync(net: Net, old: Log | null, say?: (p: Progress) => void, whose?: (owner: string) => Promise<void>): Promise<Log> {
  const began = net.now();
  const me = (await get<{ data?: { id?: string; name?: string; username?: string; weight_unit?: string } }>(net, "/v1/user/info")).data ?? {};
  await whose?.(me.id ?? "");
  // Somebody else may have signed in on this browser since. Their log starts from nothing, never from the last person's.
  const known = old?.source === "hevy" && me.id && old.owner === me.id ? old : null;
  const by = new Map((known?.workouts ?? []).map((w) => [w.id, w]));
  let all = by;
  // Ten minutes of overlap: their clock and ours need not agree, and applying a change twice does no harm.
  if (!known || !(await changes(net, by, known.synced - 10 * MINUTE))) {
    all = await everyWorkout(net, say);
    // A workout saved while we were reading shifts the pages, so ask what changed in the meantime.
    await changes(net, all, began - MINUTE);
  }
  const workouts = [...all.values()].sort((a, b) => a.t - b.t);
  const used = new Set(workouts.flatMap((w) => w.entries.map((e) => e.ex)));
  let list = known?.templates ?? {};
  if ([...used].some((id) => !list[id])) list = await templates(net).catch((e) => { if (e instanceof SignedOut) throw e; return list; });
  const unit: Unit = known ? known.unit : /^lb/.test(me.weight_unit ?? "") ? "lb" : "kg";
  return {
    source: "hevy", owner: me.id ?? "", name: me.name || me.username || "", unit, workouts, synced: began,
    templates: Object.fromEntries(Object.entries(list).filter(([id]) => used.has(id))),
  };
}
