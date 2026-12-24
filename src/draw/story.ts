import type { Lift } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, num } from "../core/units.ts";
import { esc, standing } from "../words.ts";
import { paint } from "./heat.ts";
import { iron, loadWords } from "./iron.ts";
import { animate, axis, bestAt, crisp, ease, labels, nearest, still } from "./time.ts";

export interface StoryOptions {
  lift: Lift;
  w: number;
  unit: Unit;
  /** Line under the headline. */
  lead: string;
  /** Put before the date: whose log this is. */
  tag?: string;
  /** Everything that takes the color of the moment. */
  page: HTMLElement[];
  level?: 1 | 2;
  play?: boolean;
}
const WORDS = ["your max", "your warm-up", "a work set", "heavy again", "too heavy"];

/** One weight, one bar, and the years. The page is as hot as the bar was on the day under the handle. */
export function story(el: HTMLElement, o: StoryOptions) {
  const { lift, w, unit } = o, ss = lift.sessions, a = axis(ss), reign = lift.reigns.find((r) => r.w === w), h = `h${o.level ?? 1}`;
  el.classList.add("story");
  el.innerHTML = `<div class="say"><p class="on"></p><${h} class="huge"><span class="nw">${num(w)} is</span> <span class="word nw"></span></${h}><p class="lead">${o.lead}</p></div>
    <div class="ironbox" data-gear="${lift.gear}" role="img" aria-label="${esc(`${num(w)} ${unit}: ${loadWords(w, unit, lift.gear)}`)}"></div>
    <div class="time"><div class="track"><canvas aria-hidden="true"></canvas><input type="range" min="0" max="1000" step="1" aria-label="${esc(`Drag through every ${lift.title} day in the log`)}"><span class="knob" aria-hidden="true"></span></div>
    <div class="years"><span class="tall">Tall mark: a day with ${num(w)}</span></div></div>`;
  const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
  const on = q<HTMLElement>(".on"), word = q<HTMLElement>(".word"), head = q<HTMLElement>(".huge"), box = q<HTMLElement>(".ironbox"), input = q<HTMLInputElement>("input"), knob = q<HTMLElement>(".knob"), canvas = q<HTMLCanvasElement>("canvas"), years = q<HTMLElement>(".years");
  let x = 1, stop = () => {};

  const ticks = () => {
    const r = canvas.getBoundingClientRect(), g = crisp(canvas, r.width, r.height), wide = Math.max(1, Math.min(2, (r.width / ss.length) * 0.4));
    g.fillStyle = getComputedStyle(o.page[0]!).getPropertyValue("--ink");
    for (const s of ss) {
      const has = s.sets.some((k) => k.w === w), size = has ? 26 : 11;
      g.globalAlpha = has ? 1 : 0.36;
      g.fillRect(17 + a.x(s.t) * (r.width - 34) - wide / 2, (r.height - size) / 2, wide, size);
    }
  };
  const set = (v: number) => {
    x = Math.max(0, Math.min(1, v));
    const t = a.at(x), i = nearest(ss, t), now = standing(lift, w, i);
    for (const p of o.page) paint(p, now.hot ? now.heat : Math.min(0.96, w / bestAt(ss, t)));
    if (word.textContent !== now.word) word.textContent = now.word;
    on.textContent = `${o.tag ? o.tag + " " : ""}${dateLong(ss[i]!.t)}: ${now.note}`;
    knob.style.left = `calc(17px + (100% - 34px) * ${x})`;
    input.value = String(Math.round(x * 1000));
    input.setAttribute("aria-valuetext", `${dateLong(ss[i]!.t)}: ${num(w)} is ${now.word}`);
    ticks();
  };
  const fit = () => {
    const say = q<HTMLElement>(".say"), pad = getComputedStyle(say), room = Math.min(say.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), 1330), probe = head.cloneNode(true) as HTMLElement;
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font-size:100px;width:auto";
    el.append(probe);
    const two = room < 640, parts = probe.querySelectorAll<HTMLElement>("span");
    const widest = Math.max(...WORDS.map((t) => { parts[1]!.textContent = t; return two ? Math.max(parts[0]!.offsetWidth, parts[1]!.offsetWidth) : probe.offsetWidth; }));
    probe.remove();
    head.style.fontSize = `${Math.floor(Math.min(168, innerHeight * (two ? 0.11 : 0.165), (room / widest) * 100))}px`;
    head.classList.toggle("two", two);
    box.innerHTML = iron(w, { gear: lift.gear, unit, top: ss.reduce((m, s) => Math.max(m, s.top), 0), big: true, ratio: two ? 2.85 : 4.3 });
    const wide = years.clientWidth, tall = years.querySelector(".tall")!;
    years.querySelectorAll(".y").forEach((n) => n.remove());
    const free = two ? wide - 16 : wide - (tall as HTMLElement).offsetWidth - 70;
    for (const l of labels(a, wide)) if (l.x * wide < free) tall.insertAdjacentHTML("beforebegin", `<span class="y" style="left:${l.x === 0 ? "0" : `calc(17px + (100% - 34px) * ${l.x})`}${l.x === 0 ? "" : ";transform:translateX(-50%)"}">${l.text}</span>`);
    set(x);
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
    timer = window.setTimeout(() => run(start, 1, 4600), 1500);
    input.addEventListener("pointerdown", () => clearTimeout(timer), { once: true });
  }
  fit();
  document.fonts?.ready.then(fit);
  return { set, toMax: () => { clearTimeout(timer); run(x, start, 1500); }, toNow: () => { clearTimeout(timer); run(x, 1, 1500); }, end: () => { clearTimeout(timer); stop(); watch.disconnect(); } };
}
