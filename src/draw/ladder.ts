import { isOld, type Lift, type Step, wayUp } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, num } from "../core/units.ts";
import { css, mark } from "./heat.ts";
import { iron } from "./iron.ts";
import { still } from "./time.ts";

interface Row { w: number; reps: number[]; step: Step; heat: number }
/** Sets in a row with the same weight are one row: 185 × 5, 5, 4. */
function rows(lift: Lift, i: number): Row[] {
  const out: Row[] = [];
  for (const s of wayUp(lift, i)) {
    const last = out.at(-1);
    if (last && last.w === s.set.w) last.reps.push(s.set.reps);
    else out.push({ w: s.set.w, reps: [s.set.reps], step: s, heat: s.set.heat });
  }
  return out;
}
export const oldOnes = (lift: Lift, i: number) => rows(lift, i).filter((r) => isOld(r.step.max, i)).length;

/** Every set of one day, each next to the day its weight was your max. */
export function ladder(el: HTMLElement, o: { lift: Lift; i: number; unit: Unit }) {
  const { lift, i, unit } = o, list = rows(lift, i), top = Math.max(...lift.sessions.map((s) => s.top));
  el.classList.add("ladder");
  el.innerHTML = `<ol>${list.map((r, k) => {
    const m = r.step.max, old: boolean = isOld(m, i), then = m && old ? lift.sessions[m.from]!.t : 0;
    const text = old ? `<span class="n">was your max on <b>${dateLong(then)}</b></span><span class="a"><b>${dateLong(then)}</b> the most you had lifted</span>`
      : m?.start && m.until === null ? `<span class="n"><b>The heaviest so far</b> since ${dateLong(lift.sessions[m.from]!.t)}</span>`
      : m && m.until === null ? `<span class="n"><b>Your max now</b> ${m.from === i ? "new that day" : `since ${dateLong(lift.sessions[m.from]!.t)}`}</span>`
      : m && !m.start ? `<span class="n"><b>Your max that day</b> ${m.from === i ? "for the first time" : `since ${dateLong(lift.sessions[m.from]!.t)}`}</span>`
      : m?.start ? `<span class="n">where you started <b>${dateLong(lift.sessions[m.from]!.t)}</b></span>` : r.step.since === lift.sessions[i]!.t ? `<span class="n">you passed it <b>the same day</b></span>` : `<span class="n">you passed it on <b>${dateLong(r.step.since)}</b></span>`;
    return `<li class="row${old ? " old" : ""}" data-k="${k}" style="--cold:${css(mark(r.heat))}"><span class="w">${num(r.w)}<small><span class="n">× ${r.reps.join(", ")}</span>${m && old ? `<span class="a">× ${m.reps}</span>` : ""}</small></span><span class="b"></span><span class="when">${text}</span></li>`;
  }).join("")}</ol>`;
  const boxes = [...el.querySelectorAll<HTMLElement>(".b")], olds = [...el.querySelectorAll<HTMLElement>(".row.old")];
  let ratio = 0;
  const draw = () => {
    const r = boxes[0]!.getBoundingClientRect(), next = Math.round((r.width / Math.max(1, r.height)) * 20) / 20;
    if (!r.width || next === ratio) return;
    ratio = next;
    boxes.forEach((b, k) => (b.innerHTML = iron(list[k]!.w, { gear: lift.gear, unit, top, ratio })));
  };
  const watch = new ResizeObserver(draw);
  watch.observe(el); draw();
  let timers: number[] = [];
  const show = (then: boolean) => {
    timers.forEach(clearTimeout);
    timers = olds.map((r, k) => window.setTimeout(() => r.classList.toggle("then", then), still() ? 0 : k * (then ? 210 : 90)));
    olds.forEach((r) => { r.querySelectorAll(".n").forEach((n) => n.setAttribute("aria-hidden", String(then))); r.querySelectorAll(".a").forEach((n) => n.setAttribute("aria-hidden", String(!then))); });
  };
  show(false);
  return { show, old: olds.length, end: () => { timers.forEach(clearTimeout); watch.disconnect(); } };
}

/** Puts the light thumb of a switch under the pressed button. */
export function thumb(el: HTMLElement) {
  const place = () => { const b = el.querySelector<HTMLElement>("[aria-pressed=true]"); if (b) { el.style.setProperty("--l", `${b.offsetLeft}px`); el.style.setProperty("--w", `${b.offsetWidth}px`); } };
  new ResizeObserver(place).observe(el);
  place();
  return place;
}

/** The two-way switch over a ladder. */
export function thenNow(el: HTMLElement, now: string, change: (then: boolean) => void) {
  el.classList.add("switch");
  el.innerHTML = `<button type="button" aria-pressed="true">${now}</button><button type="button" aria-pressed="false">When it was the max</button>`;
  const b = [...el.querySelectorAll("button")], place = thumb(el);
  const set = (then: boolean) => { b.forEach((x, i) => x.setAttribute("aria-pressed", String((i === 1) === then))); place(); change(then); };
  b.forEach((x, i) => x.addEventListener("click", () => set(i === 1)));
  return set;
}
