import type { Session } from "../core/lives.ts";

const DAY = 86_400_000;
export interface Axis { t0: number; t1: number; x: (t: number) => number; at: (x: number) => number }
/** Share of the way from the first day to the last, both ways. A log of one day still has a middle. */
export function axis(ss: Session[]): Axis {
  const t0 = ss[0]!.t, t1 = Math.max(ss.at(-1)!.t, t0 + DAY);
  return { t0, t1, x: (t) => (t - t0) / (t1 - t0), at: (x) => t0 + x * (t1 - t0) };
}
export const nearest = (ss: Session[], t: number) => {
  let best = 0;
  for (let i = 1; i < ss.length; i++) if (Math.abs(ss[i]!.t - t) < Math.abs(ss[best]!.t - t)) best = i;
  return best;
};
/** Best single between two sessions, so a color drifts instead of jumping. */
export function bestAt(ss: Session[], t: number): number {
  const i = ss.findIndex((s) => s.t > t);
  if (i < 0) return ss.at(-1)!.best;
  if (i === 0) return ss[0]!.best;
  const a = ss[i - 1]!, b = ss[i]!;
  return a.best + (b.best - a.best) * ((t - a.t) / (b.t - a.t));
}
/** Years for a long log, months for a short one, never closer than a label is wide. */
export function labels(a: Axis, width: number, gap = 64): { x: number; text: string }[] {
  const out: { x: number; text: string }[] = [], first = new Date(a.t0), days = (a.t1 - a.t0) / DAY;
  const add = (t: number, text: string) => { const x = Math.max(0, a.x(t)); if (x <= 1 && (!out.length || (x - out.at(-1)!.x) * width >= gap)) out.push({ x, text }); };
  if (days > 540) {
    for (let y = first.getFullYear() + 1; new Date(y, 0, 1).getTime() < a.t1; y++) add(new Date(y, 0, 1).getTime(), String(y));
    if (!out.length || out[0]!.x * width >= gap) out.unshift({ x: 0, text: String(first.getFullYear()) });
  } else {
    add(a.t0, first.toLocaleDateString("en-US", { month: "short", day: "numeric" }));
    for (let m = 1; m < 20; m++) add(new Date(first.getFullYear(), first.getMonth() + m, 1).getTime(), new Date(first.getFullYear(), first.getMonth() + m, 1).toLocaleDateString("en-US", { month: "short" }));
  }
  return out;
}
/** Where words fit in one line, the most important first: at their own spot or pushed back from the edge. Null when another word is there. */
export function place(all: { x: number; w: number }[], from: number, to: number): (number | null)[] {
  const put: [number, number][] = [];
  return all.map(({ x, w }) => {
    const l = Math.min(x, to - w);
    if (l < from || put.some(([a, b]) => l < b + 12 && l + w > a - 12)) return null;
    put.push([l, l + w]);
    return l;
  });
}
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
/** Runs until done or stopped. Returns the stop. */
export function animate(ms: number, step: (k: number) => void, end?: () => void): () => void {
  let id = 0;
  const s = performance.now(), f = (n: number) => { const k = Math.min(1, Math.max(0, (n - s) / ms)); step(k); if (k < 1) id = requestAnimationFrame(f); else end?.(); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}
/**
 * Brings a drawing onto the screen before it starts to move. One taller than the screen begins at its bottom, where the
 * oldest days are, and `top` goes on to the newest, unless the page was scrolled by hand meanwhile.
 */
export function look(el: HTMLElement): { there: Promise<void>; top: () => void } {
  const edge = 16, foot = parseFloat(getComputedStyle(el).scrollMarginBottom) || edge, room = innerHeight - edge - foot, r = el.getBoundingClientRect();
  const tall = r.height > room, seen = Math.min(r.bottom, innerHeight - foot) - Math.max(r.top, edge);
  if (!tall && seen > r.height - 40) return { there: Promise.resolve(), top: () => {} };
  let rest = -1;
  scrollBy({ top: tall ? r.bottom - innerHeight + foot : r.top - edge - (room - r.height) / 2, behavior: "smooth" });
  const there = new Promise<void>((ok) => {
    const s = performance.now();
    let was = -1, same = 0;
    const f = () => { same = scrollY === was ? same + 1 : 0; was = scrollY; if (same > 8 || performance.now() - s > 1200) { rest = scrollY; ok(); } else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  return { there, top: () => { if (!tall || rest < 0) return; if (Math.abs(scrollY - rest) < 3) scrollBy({ top: el.getBoundingClientRect().top - edge, behavior: "smooth" }); rest = -1; } };
}
export function crisp(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d")!;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}
