import { type Chapter, chapters } from "../core/chapters.ts";
import type { Lift } from "../core/lives.ts";
import type { Unit, Workout } from "../core/types.ts";
import { dateLong } from "../core/units.ts";
import { esc, plain, say } from "../words.ts";
import { crisp } from "./time.ts";

export interface Day { id: string; t: number; title: string; lifts: { lift: Lift; i: number }[]; lines: { c: Chapter; lift: Lift }[]; entries: string[]; /** Every lift of the day is in its first two sessions, where nothing counts as a max yet. */ early: boolean }
const RANK: Record<Chapter["kind"], number> = { heaviest: 0, cooled: 1, hot: 2, back: 3, reps: 4 };

/** Every workout with what changed in it, oldest first. */
export function days(log: Workout[], lifts: Lift[]): Day[] {
  const at = new Map<string, { lift: Lift; i: number }[]>();
  for (const lift of lifts) lift.sessions.forEach((s, i) => at.set(s.wid, [...(at.get(s.wid) ?? []), { lift, i }]));
  return [...log].sort((a, b) => a.t - b.t).map((w) => {
    const order = w.entries.map((e) => e.ex), here = (at.get(w.id) ?? []).sort((a, b) => order.indexOf(a.lift.ex) - order.indexOf(b.lift.ex));
    const lines = here.flatMap(({ lift, i }) => chapters(lift, i).map((c) => ({ c, lift })));
    return { id: w.id, t: w.t, title: w.title, lifts: here, lines: lines.sort((a, b) => RANK[a.c.kind] - RANK[b.c.kind]), entries: [...new Set(w.entries.map((e) => e.title))], early: here.length > 0 && here.every((h) => h.i < 2) };
  });
}

/** The card a workout gets. Orange for a new max, dark for one that cooled, only an outline when nothing changed. */
export function dayCard(el: HTMLElement, d: Day, unit: Unit, most = 3, head = true) {
  const kinds = d.lines.map((l) => l.c.kind);
  el.className = `day ${kinds.includes("heaviest") ? "new" : kinds.includes("cooled") ? "cool" : ""}`;
  el.innerHTML = `${head ? `<p class="d"><span>${dateLong(d.t)}</span><span>${esc(d.title)}</span></p>` : ""}<ul>${d.lines.length
    ? d.lines.slice(0, most).map(({ c, lift }) => { const s = say(c, unit); return `<li><b>${s.big}</b><span>${esc(plain(lift.title))}. ${s.small}</span></li>`; }).join("")
    : d.early ? `<li><b>Finding a starting weight</b><span>The first two days of a lift only set the starting point. Old Max keeps score from the third.</span></li>`
    : `<li><b>An ordinary day</b><span>No new max, no old one passed. Most of getting strong looks like this.</span></li>`}</ul>${d.lines.length > most ? `<p class="rest">And ${d.lines.length - most} smaller change${d.lines.length - most === 1 ? "" : "s"}.</p>` : ""}`;
}

/** The workouts around the open one: orange for a new max, light when something else changed. Tap to go there. */
export function strip(c: HTMLCanvasElement, list: Day[], go: (i: number) => void) {
  let at = list.length - 1, step = 1, from = 0;
  const draw = () => {
    const r = c.getBoundingClientRect(), show = Math.min(list.length, Math.max(20, Math.round(r.width / 7.4))), g = crisp(c, r.width, r.height);
    step = Math.min(16, r.width / show); from = Math.max(0, Math.min(list.length - show, at - show + Math.ceil(show / 5)));
    for (let i = 0; i < show; i++) {
      const k = list[from + i];
      if (!k) break;
      const here = from + i === at, big = k.lines.some((l) => l.c.kind === "heaviest"), h = here ? 46 : big ? 32 : k.lines.length ? 20 : 7;
      g.fillStyle = here ? "#f6ece4" : big ? "#fb8b47" : k.lines.length ? "#a88b7d" : "#5f4a44";
      g.beginPath(); g.roundRect(i * step + step * 0.2, (r.height - h) / 2, step * 0.6, h, 2); g.fill();
    }
  };
  const tap = (e: MouseEvent) => { const i = from + Math.floor((e.clientX - c.getBoundingClientRect().left) / step); if (list[i]) go(i); };
  c.addEventListener("click", tap);
  const watch = new ResizeObserver(draw);
  watch.observe(c);
  return { show: (i: number) => { at = i; draw(); }, end: () => watch.disconnect() };
}
