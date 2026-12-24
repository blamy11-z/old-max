import { biography, type Lift } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, daysBetween, num } from "../core/units.ts";
import { css, mark } from "./heat.ts";
import { his, turns } from "../words.ts";
import { animate, axis, bestAt, crisp, labels, nearest, place, still } from "./time.ts";

const GAP = 28;
export interface Spot { w: number; t: number; heat: number; away: number }
/**
 * Every weight that was ever your max on one lift, as rods of iron. A rod starts on the day the weight was your max
 * and cools as you get stronger. Time off warms it up again.
 */
export function field(el: HTMLElement, o: { lift: Lift; unit: Unit; sel?: number; pick?: (w: number) => void; point?: (s: Spot | null) => void; his?: boolean; clear?: HTMLElement }) {
  const { lift } = o, ss = lift.sessions, a = axis(ss);
  el.classList.add("field");
  el.innerHTML = `<canvas role="img" aria-label="Every old max of this lift as a bar over time. It starts on the day it was the max. Color shows how close it was to the best of each day."></canvas><ul class="lanes"></ul><div class="notes"></div><p class="key"><span>light that day</span><i style="background:linear-gradient(90deg,${[0.4, 0.6, 0.75, 0.85, 0.93, 1].map((h) => css(mark(h))).join()})"></i><span>a max</span></p>`;
  const voice = o.his ? his : (s: string) => s;
  const canvas = el.querySelector("canvas")!, lanes = el.querySelector("ul")!, notes = el.querySelector<HTMLElement>(".notes")!;
  const own = lift.reigns.filter((r) => !r.start), maxes = (own.length ? own : lift.reigns).slice().reverse(), row = new Map(maxes.map((m, i) => [m.w, i]));
  el.style.setProperty("--rods", String(maxes.length));
  let sel = o.sel !== undefined && row.has(o.sel) ? o.sel : maxes[0]!.w, upto = 1, stop = () => {}, W = 0, H = 0, L = 0, R = 0, T = 0, step = 0, thick = 0, small = false, at: number | null = null;
  /** The best of the days around, so that one good workout does not cut the color in two. */
  const calm = (t: number) => { let sum = 0, all = 0; for (let d = -28; d <= 28; d += 7) { const k = 35 - Math.abs(d); sum += bestAt(ss, t + d * 86_400_000) * k; all += k; } return sum / all; };
  const x = (t: number) => L + a.x(t) * (R - L), y = (w: number) => T + (row.get(w)! + 0.5) * step;

  const measure = () => {
    W = el.clientWidth; small = W < 720;
    el.classList.toggle("small", small);
    H = el.clientHeight - (small ? 34 : 0); canvas.style.height = `${H}px`;
    L = 0; R = W - (small ? 58 : 268); T = 4; step = (H - 40 - T) / maxes.length; thick = Math.max(3, Math.min(small ? 14 : 22, step * 0.5));
  };
  /** Where a rod is drawn. A max of last week is still as long as it is thick. */
  const ends = (m: { w: number; from: number }) => {
    const h = m.w === sel ? thick * 1.5 : thick, x1 = Math.max(x(Math.min(a.t1, a.at(upto))), L + h);
    return { h, x0: Math.min(x(ss[m.from]!.t), x1 - h), x1 };
  };
  const paint = () => {
    const g = crisp(canvas, W, H), stopT = a.at(upto);
    g.font = "400 15px Switzer, sans-serif";
    for (const l of labels(a, R - L)) {
      const X = L + l.x * (R - L);
      g.fillStyle = "#b7a79c"; g.fillText(l.text, X, H - 6);
      g.fillStyle = "#f6ece4"; g.globalAlpha = 0.3; g.fillRect(X, H - 36, 1, 9); g.globalAlpha = 1;
    }
    const tail = "last workout", wide = g.measureText(tail).width, last = labels(a, R - L).at(-1);
    if (upto === 1 && (!last || L + last.x * (R - L) + 60 < R - wide)) { g.fillStyle = "#b7a79c"; g.fillText(tail, R - wide, H - 6); }
    for (const m of maxes) {
      const from = ss[m.from]!.t, to = Math.min(a.t1, stopT);
      if (from > stopT) continue;
      const on = m.w === sel, { h, x0, x1 } = ends(m), Y = y(m.w), heat = g.createLinearGradient(x0, 0, x1, 0), n = Math.max(2, Math.min(160, Math.round((x1 - x0) / 7)));
      for (let k = 0; k <= n; k++) heat.addColorStop(k / n, css(mark(m.w / calm(from + ((to - from) * k) / n))));
      g.globalAlpha = on ? 1 : 0.86; g.fillStyle = heat;
      g.beginPath(); g.roundRect(x0, Y - h / 2, x1 - x0, h, Math.min(6, h / 2)); g.fill();
      // Light falls from above, like on every other piece of iron here.
      const light = g.createLinearGradient(0, Y - h / 2, 0, Y + h / 2);
      light.addColorStop(0, "rgb(255 240 225 / .26)"); light.addColorStop(0.38, "rgb(255 240 225 / 0)"); light.addColorStop(1, "rgb(28 14 8 / .34)");
      g.fillStyle = light; g.fill();
      if (!on || h < 19) continue;
      // The chosen rod says what its colors mean.
      g.globalAlpha = 1; g.font = `500 ${small ? 13 : 15}px Clash, sans-serif`; g.fillStyle = "#1c0e08"; g.textBaseline = "middle";
      const words = turns(lift, m.w).filter((c) => c.t <= stopT);
      place(words.map((c) => ({ x: x(c.t) + 9, w: g.measureText(c.word).width })), x0 + 12, x1 - 9).forEach((X, i) => { if (X !== null) g.fillText(words[i]!.word, X, Y + 1); });
      g.textBaseline = "alphabetic"; g.font = "400 15px Switzer, sans-serif";
    }
    g.globalAlpha = 1;
    if (at !== null && upto === 1) { g.fillStyle = "#f6ece4"; g.beginPath(); g.roundRect(x(at) - 1.5, y(sel) - thick * 1.15, 3, thick * 2.3, 1.5); g.fill(); }
  };
  const status = (w: number) => {
    const b = biography(lift, w)!, r = b.reign!;
    return voice(r.until === null ? "your max now" : `${Math.round(b.heatNow * 100)}% of your best`);
  };
  const label = () => {
    const each = Math.max(1, Math.ceil((small ? 24 : 27) / step));
    lanes.innerHTML = maxes.map((m, i) => `<li><button type="button" aria-pressed="${m.w === sel}" data-w="${m.w}" style="top:${y(m.w)}px"${i % each && m.w !== sel ? ' class="sr" tabindex="-1"' : ""}><b>${num(m.w)}</b>${small ? "" : `<span>${status(m.w)}</span>`}</button></li>`).join("");
  };
  /** The day it was the max is written over the start of the chosen rod, where the staircase leaves room. */
  const caption = () => {
    notes.innerHTML = "";
    const m = maxes.find((k) => k.w === sel)!;
    if (ss[m.from]!.t > a.at(upto)) return;
    const p = document.createElement("p"), wide = small ? 96 : 210, { x0 } = ends(m), left = x0 > wide;
    p.className = "note"; p.innerHTML = `<b>${voice(m.until === null ? "Your max" : "Was your max")}</b> ${small ? "" : dateLong(ss[m.from]!.t)}`;
    const above = `left:${x0}px;top:${y(sel) - thick * 0.75 - 26}px`;
    p.style.cssText = left ? `right:${W - x0 + 12}px;top:${y(sel) - 11}px` : above;
    notes.append(p);
    // On the front page a paragraph shares this corner. The words go over the rod when they would run into it.
    const n = p.getBoundingClientRect(), c = o.clear?.getBoundingClientRect();
    if (left && c && n.left < c.right + 16 && n.top < c.bottom && n.bottom > c.top) p.style.cssText = above;
  };
  const draw = () => { if (!el.clientWidth) return; measure(); paint(); label(); caption(); };
  const pick = (w: number, tell = true) => { sel = w; label(); paint(); caption(); if (tell) o.pick?.(w); };
  const play = (from = 0, ms = 4200) => { stop(); if (still()) { upto = 1; return draw(); } at = null; stop = animate(ms, (k) => { upto = from + (1 - from) * k; paint(); caption(); }); };

  lanes.addEventListener("click", (e) => { const b = (e.target as Element).closest("button"); if (b) { stop(); upto = 1; at = null; pick(+b.dataset.w!); lanes.querySelector<HTMLElement>("[aria-pressed=true]")?.focus({ preventScroll: true }); } });
  const over = (e: PointerEvent, tap: boolean) => {
    if (upto < 1 && !tap) return;
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, i = Math.floor((e.clientY - r.top - T) / step), m = maxes[i];
    const on = m && px > x(ss[m.from]!.t) - 8 && px < R + 4 ? m : null;
    canvas.style.cursor = on ? "pointer" : "";
    if (!on) { if (at !== null) { at = null; paint(); o.point?.(null); } return; }
    if (tap) { stop(); upto = 1; }
    const t = Math.max(ss[on.from]!.t, Math.min(a.t1, a.at((px - L) / (R - L)))), k = nearest(ss, t);
    at = ss[k]!.t;
    if (on.w !== sel) pick(on.w); else { paint(); caption(); }
    const next = ss.findIndex((s) => s.t > t);
    o.point?.({ w: on.w, t: at, heat: on.w / ss[k]!.best, away: next > 0 ? Math.max(0, daysBetween(ss[next - 1]!.t, ss[next]!.t) - GAP) : 0 });
  };
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") over(e, false); });
  canvas.addEventListener("pointerup", (e) => over(e, true));
  canvas.addEventListener("pointerleave", () => { if (at !== null && matchMedia("(hover: hover)").matches) { at = null; paint(); o.point?.(null); } });
  const watch = new ResizeObserver(draw);
  watch.observe(el); draw();
  document.fonts?.ready.then(draw);
  return { pick, play, get sel() { return sel; }, end: () => { stop(); watch.disconnect(); } };
}
