import type { Lift } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, num } from "../core/units.ts";
import { esc, standing, turns } from "../words.ts";
import { css, mark, paint } from "./heat.ts";
import { iron, loadWords } from "./iron.ts";
import { animate, axis, bestAt, crisp, ease, labels, nearest, place, still } from "./time.ts";

export interface StoryOptions {
  lift: Lift;
  w: number;
  unit: Unit;
  /** A headline of its own. Then the sentence about the weight moves down to the bar. */
  title?: string;
  /** Whose weight it is, when it is not yours. */
  who?: string;
  /** Line under the headline. */
  lead: string;
  /** Buttons under the line. */
  acts?: string;
  /** Put before the date: whose log this is. */
  tag?: string;
  /** Everything that takes the color of the moment. */
  page: HTMLElement[];
  level?: 1 | 2;
  play?: boolean;
}
const WORDS = ["your max", "your heaviest", "your warm-up", "a work set", "light now", "heavy again", "too heavy"];

/** One weight, one bar, and the years. The page is as hot as the bar was on the day under the handle. */
export function story(el: HTMLElement, o: StoryOptions) {
  const { lift, w, unit } = o, ss = lift.sessions, a = axis(ss), reign = lift.reigns.find((r) => r.w === w), h = `h${o.level ?? 1}`;
  el.classList.add("story");
  el.innerHTML = `${o.title
    ? `<div class="say"><${h} class="claim">${o.title}</${h}><p class="lead">${o.lead}</p>${o.acts ?? ""}</div><div class="live"><div class="cap"><p class="is"><span class="nw">${num(w)} is</span> <span class="word nw"></span></p><p class="on"></p></div>`
    : `<div class="say"><p class="on"></p><${h} class="huge"><span class="nw">${num(w)} is</span> <span class="word nw"></span></${h}><p class="lead">${o.lead}</p>${o.acts ?? ""}</div>`}
    <div class="ironbox" data-gear="${lift.gear}" role="img" aria-label="${esc(`${num(w)} ${unit}: ${loadWords(w, unit, lift.gear)}`)}"></div>${o.title ? "</div>" : ""}
    <div class="time"><div class="track"><canvas aria-hidden="true"></canvas><input type="range" min="0" max="1000" step="1" aria-label="${esc(`Drag through every ${lift.title} day in the log`)}"><div class="turns" aria-hidden="true" data-overlap-ok></div><span class="knob" aria-hidden="true"></span></div>
    <div class="years"><span class="tall">Drag to any day</span></div></div>`;
  const whose = (t: string) => (o.who ? t.replace("your", `${o.who}'s`) : t);
  const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
  const on = q<HTMLElement>(".on"), word = q<HTMLElement>(".word"), head = q<HTMLElement>(o.title ? ".is" : ".huge"), box = q<HTMLElement>(".ironbox"), input = q<HTMLInputElement>("input"), knob = q<HTMLElement>(".knob"), canvas = q<HTMLCanvasElement>("canvas"), years = q<HTMLElement>(".years");
  let x = 1, stop = () => {}, says: { el: HTMLElement; from: number; to: number }[] = [], room = 0;

  const ticks = () => {
    // The years as one rod of the same iron: only an outline until the first time, then as hot as the weight was.
    const r = canvas.getBoundingClientRect(), g = crisp(canvas, r.width, r.height), h = 12, y = (r.height - h) / 2, X = (t: number) => 17 + a.x(t) * (r.width - 34);
    const first = ss[(reign ?? lift.reigns.find((k) => k.w >= w) ?? lift.reigns[0]!).from]!.t, x0 = X(first), x1 = r.width - 11;
    g.fillStyle = "rgb(246 236 228 / .14)"; g.beginPath(); g.roundRect(11, y, r.width - 22, h, 6); g.fill();
    const heat = g.createLinearGradient(x0, 0, x1, 0);
    for (let k = 0; k <= 80; k++) heat.addColorStop(k / 80, css(mark(w / bestAt(ss, first + ((a.t1 - first) * k) / 80))));
    g.fillStyle = heat; g.beginPath(); g.roundRect(x0 - 6, y, x1 - x0 + 6, h, 6); g.fill();
  };
  /** What the colors of the rod mean, written over the days they begin. */
  const marks = (wide: number) => {
    const row = q<HTMLElement>(".turns"), all = reign ? [{ t: ss[reign.from]!.t, word: reign.start ? "start" : "max" }, ...turns(lift, w)] : [];
    row.innerHTML = all.map((m) => `<span>${m.word}</span>`).join("");
    const words = [...row.querySelectorAll<HTMLElement>("span")];
    const spots = all.map((m, i) => ({ x: 11 + (wide - 34) * a.x(m.t), w: words[i]!.offsetWidth }));
    // Pushed far back from the edge, a word would stand over days it is not about.
    place(spots, 0, wide - 40).forEach((x, i) => { if (x === null || spots[i]!.x - x > 14) words[i]!.remove(); else words[i]!.style.left = `${x}px`; });
    says = words.filter((s) => s.isConnected).map((s) => ({ el: s, from: s.offsetLeft, to: s.offsetLeft + s.offsetWidth })); room = wide;
  };
  const set = (v: number) => {
    x = Math.max(0, Math.min(1, v));
    const t = a.at(x), i = nearest(ss, t), now = standing(lift, w, i);
    for (const p of o.page) paint(p, now.hot ? now.heat : Math.min(0.96, w / bestAt(ss, t)));
    if (word.textContent !== whose(now.word)) {
      const first = !word.textContent;
      word.textContent = whose(now.word);
      if (!first && !still()) word.animate([{ opacity: 0, transform: "translateY(.18em)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
    }
    on.textContent = `${o.tag ? o.tag + " " : ""}${dateLong(ss[i]!.t)}: ${now.note}`;
    knob.style.left = `calc(17px + (100% - 34px) * ${x})`;
    // The handle never stands on a word: the word steps aside, and the headline says the same.
    const at = 17 + (room - 34) * x;
    for (const s of says) s.el.classList.toggle("under", at + 23 > s.from && at - 23 < s.to);
    input.value = String(Math.round(x * 1000));
    input.setAttribute("aria-valuetext", `${dateLong(ss[i]!.t)}: ${num(w)} is ${whose(now.word)}`);
  };
  const fit = () => {
    const say = q<HTMLElement>(".say"), pad = getComputedStyle(say), room = Math.min(say.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), 1330), probe = head.cloneNode(true) as HTMLElement;
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font-size:100px;width:auto";
    el.append(probe);
    const two = room < 640, parts = probe.querySelectorAll<HTMLElement>("span");
    const widest = Math.max(...WORDS.map((t) => { parts[1]!.textContent = t; return two ? Math.max(parts[0]!.offsetWidth, parts[1]!.offsetWidth) : probe.offsetWidth; }));
    probe.remove();
    if (!o.title) head.style.fontSize = `${Math.floor(Math.min(168, innerHeight * (two ? 0.11 : 0.165), (room / widest) * 100))}px`;
    if (!o.title) head.classList.toggle("two", two);
    box.innerHTML = iron(w, { gear: lift.gear, unit, top: ss.reduce((m, s) => Math.max(m, s.top), 0), big: true, ratio: two ? 2.85 : 4.3 });
    const wide = years.clientWidth, tall = years.querySelector(".tall")!;
    years.querySelectorAll(".y").forEach((n) => n.remove());
    const free = two ? wide - 16 : wide - (tall as HTMLElement).offsetWidth - 70;
    for (const l of labels(a, wide)) if (l.x * wide < free) tall.insertAdjacentHTML("beforebegin", `<span class="y" style="left:${l.x === 0 ? "0" : `calc(17px + (100% - 34px) * ${l.x})`}${l.x === 0 ? "" : ";transform:translateX(-50%)"}">${l.text}</span>`);
    marks(wide); ticks(); set(x);
  };
  const run = (from: number, to: number, ms: number) => { stop(); if (still()) return set(to); stop = animate(ms, (k) => set(from + (to - from) * ease(k))); };

  input.addEventListener("input", () => { stop(); set(+input.value / 1000); });
  input.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12 }[e.key];
    if (!step) return;
    e.preventDefault(); stop();
    set(a.x(ss[Math.max(0, Math.min(ss.length - 1, nearest(ss, a.at(x)) + step))]!.t));
  });
  const watch = new ResizeObserver(() => fit());
  watch.observe(el);
  const start = reign ? a.x(ss[reign.from]!.t) : 1;
  let timer = 0;
  if (o.play && reign && !still()) {
    x = start;
    timer = window.setTimeout(() => run(start, 1, 6400), 1600);
    input.addEventListener("pointerdown", () => clearTimeout(timer), { once: true });
  }
  fit();
  document.fonts?.ready.then(fit);
  return { set, toMax: () => { clearTimeout(timer); run(x, start, 1500); }, toNow: () => { clearTimeout(timer); run(x, 1, 1500); }, end: () => { clearTimeout(timer); stop(); watch.disconnect(); } };
}
