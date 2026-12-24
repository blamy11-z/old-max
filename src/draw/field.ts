import type { Lift } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, dateShort, daysBetween, num } from "../core/units.ts";
import { nth, reps } from "../words.ts";
import { css, mark } from "./heat.ts";
import { animate, axis, crisp, labels, still } from "./time.ts";

const GAP = 28;
/**
 * Every weight of one lift over the whole log. Height is the weight, a mark is a day with it,
 * and color is how close that weight was to your best on that day. A line runs from the day a weight was your max.
 */
export function field(el: HTMLElement, o: { lift: Lift; unit: Unit; sel?: number; pick?: (w: number) => void }) {
  const { lift } = o, ss = lift.sessions, a = axis(ss), end = ss.length - 1;
  el.classList.add("field");
  el.innerHTML = `<canvas role="img" aria-label="Every weight of this lift over time. Color shows how close it was to the best of that day."></canvas><ul class="lanes"></ul><p class="note"></p>`;
  const canvas = el.querySelector("canvas")!, lanes = el.querySelector("ul")!, note = el.querySelector<HTMLElement>(".note")!;
  const days = new Map<number, number[]>();
  ss.forEach((s, i) => new Set(s.sets.map((x) => x.w)).forEach((w) => days.set(w, [...(days.get(w) ?? []), i])));
  const all = [...days.keys()], lo = Math.min(...all), hi = Math.max(...all), maxes = lift.reigns.filter((r) => !r.start || lift.reigns.length === 1);
  let sel = o.sel ?? maxes.at(-1)?.w ?? hi, upto = 1, stop = () => {}, W = 0, H = 0, L = 0, R = 0, T = 0, B = 0, small = false, shown: number[] = [];
  const x = (t: number) => L + a.x(t) * (R - L), y = (w: number) => (hi === lo ? (T + B) / 2 : B - ((w - lo) / (hi - lo)) * (B - T));

  const measure = () => {
    W = el.clientWidth; H = el.clientHeight; small = W < 720;
    el.classList.toggle("small", small);
    L = 4; R = W - (small ? 62 : 196); T = 26; B = H - 42;
    // The heaviest one first, then the ones lifted most. Two labels never closer than a line of text.
    shown = [];
    for (const w of [...new Set([maxes.at(-1)?.w ?? hi, sel, ...maxes.map((r) => r.w).sort((p, q) => days.get(q)!.length - days.get(p)!.length)])]) if (shown.length < 10 && shown.every((s) => Math.abs(y(s) - y(w)) >= 27)) shown.push(w);
    shown.sort((p, q) => q - p);
  };
  const paint = () => {
    const g = crisp(canvas, W, H), stopT = a.at(upto), quiet = "#b7a79c";
    g.font = "500 15px Switzer, sans-serif"; g.fillStyle = quiet;
    for (const l of labels(a, R - L)) { g.fillText(l.text, L + l.x * (R - L) - (l.x ? 0 : 0), H - 8); if (l.x) { g.globalAlpha = 0.4; g.fillRect(L + l.x * (R - L), H - 34, 1, 9); g.globalAlpha = 1; } }
    for (const m of maxes) {
      const last = days.get(m.w)!.at(-1)!, on = m.w === sel;
      for (let i = m.from; i < last && ss[i]!.t < stopT; i++) {
        const p = ss[i]!, n = ss[i + 1]!, away = daysBetween(p.t, n.t) > GAP, x1 = x(p.t), x2 = x(Math.min(n.t, stopT)), h = on ? 5 : 2;
        g.globalAlpha = on ? 1 : 0.55; g.fillStyle = css(mark(m.w / p.best));
        if (away) for (let k = x1 + 3; k < x2; k += 8) g.fillRect(k, y(m.w) - h / 2, 3, h);
        else g.fillRect(x1, y(m.w) - h / 2, x2 - x1 + 0.6, h);
      }
    }
    const mw = Math.max(1.6, Math.min(9, ((R - L) / ss.length) * 0.62));
    for (const s of ss) {
      if (s.t > stopT) break;
      for (const w of new Set(s.sets.map((k) => k.w))) {
        const on = w === sel, h = on ? 22 : small ? 8 : 12, was = maxes.some((m) => m.w === w);
        g.globalAlpha = on || was ? 1 : 0.5; g.fillStyle = css(mark(w / s.best));
        g.beginPath(); g.roundRect(x(s.t) - mw / 2, y(w) - h / 2, mw, h, mw / 2.6); g.fill();
      }
    }
    g.globalAlpha = 1;
  };
  const words = (w: number) => {
    const last = days.get(w)!.at(-1)!, s = ss[last]!, k = s.sets.findIndex((q) => q.w === w), n = Math.max(...s.sets.filter((q) => q.w === w).map((q) => q.reps));
    if (last !== end) return daysBetween(s.t, ss[end]!.t) > 300 ? `last in ${new Date(s.t).toLocaleDateString("en-US", { month: "short", year: "numeric" })}` : `last on ${dateShort(s.t)}`;
    return `${reps(n)}, ${w === maxes.at(-1)?.w ? "your max" : `${nth(k)} set`}`;
  };
  const label = () => {
    lanes.innerHTML = shown.map((w) => `<li><button type="button" aria-pressed="${w === sel}" data-w="${w}" style="top:${y(w)}px"><b>${num(w)}</b>${small ? "" : `<span>${words(w)}</span>`}</button></li>`).join("");
  };
  const caption = () => {
    const r = maxes.find((m) => m.w === sel);
    note.hidden = upto < 1 || !r;
    if (!r || upto < 1) return;
    const t = ss[r.from]!.t, X = x(t), right = X + 230 > R;
    note.innerHTML = `<b>${dateLong(t)}</b>${small ? "" : `, ${reps(r.reps)}, your max`}`;
    note.style.cssText = `top:${y(sel) - 34}px;${right ? `right:${W - X}px` : `left:${X}px`}`;
  };
  const draw = () => { measure(); paint(); label(); caption(); };
  const pick = (w: number, tell = true) => { sel = w; if (!shown.includes(w)) { measure(); label(); } paint(); caption(); lanes.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.w! === w))); if (tell) o.pick?.(w); };
  const play = (from = 0, ms = 4200) => { stop(); if (still()) { upto = 1; return draw(); } stop = animate(ms, (k) => { upto = from + (1 - from) * k; paint(); caption(); }); };

  lanes.addEventListener("click", (e) => { const b = (e.target as Element).closest("button"); if (b) { stop(); upto = 1; pick(+b.dataset.w!); } });
  const near = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const m = maxes.filter((k) => px > x(ss[k.from]!.t) - 10 && px < x(ss[days.get(k.w)!.at(-1)!]!.t) + 14).sort((p, q) => Math.abs(y(p.w) - py) - Math.abs(y(q.w) - py))[0];
    return m && Math.abs(y(m.w) - py) < 15 ? m.w : null;
  };
  canvas.addEventListener("pointermove", (e) => { if (upto < 1) return; const w = near(e); canvas.style.cursor = w ? "pointer" : ""; if (w && w !== sel && e.pointerType === "mouse") pick(w); });
  canvas.addEventListener("pointerup", (e) => { const w = near(e); if (w) { stop(); upto = 1; pick(w); } });
  const watch = new ResizeObserver(draw);
  watch.observe(el); draw();
  document.fonts?.ready.then(draw);
  return { pick, play, get sel() { return sel; }, end: () => { stop(); watch.disconnect(); } };
}
