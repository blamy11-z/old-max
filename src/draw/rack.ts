import { type Lift, type Reign } from "../core/lives.ts";
import { change, judge, meetings, neighbors, type Verdict, type WarmUp, warmUp } from "../core/rack.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, dateShort, daysBetween, kit, loadable, num, plates } from "../core/units.ts";
import { esc, plain, reps } from "../words.ts";
import { css, metal } from "./heat.ts";
import { iron } from "./iron.ts";

export interface RackOptions {
  lifts: Lift[];
  lift: Lift;
  w: number;
  unit: Unit;
  /** How many warm-up steps are already done. */
  done?: number;
  changed?: (lift: Lift, w: number, done: number) => void;
}
const list = (a: number[]) => (a.length > 1 ? `${a.slice(0, -1).map(num).join(", ")} and ${num(a.at(-1)!)}` : num(a[0]!));
const RECENT = 60;
/** The heaviest set of the last day: what most people want to know about first. */
export const lately = (lift: Lift) => lift.sessions.at(-1)!.top;

/** What to do to the bar between two loads, one side. */
function move(lift: Lift, from: number | null, to: number, unit: Unit): string {
  if (lift.gear === "dumbbell") return `${num(to)} ${unit} dumbbells`;
  if (lift.gear !== "barbell") return from === null ? `Set it to ${num(to)}` : `${to > from ? "Up" : "Down"} to ${num(to)}`;
  const now = plates(to, unit);
  if (!now.side.length) return "Just the bar";
  if (from === null) return `${list(now.side)} on each side`;
  const { off, on } = change(plates(from, unit).side, now.side);
  return [off.length ? `${list(off)} off` : "", on.length ? `${list(on)} on` : ""].filter(Boolean).join(", ") + (off.length || on.length ? ", each side" : "Same load");
}
function said(v: Verdict, w: number, n: number, near: { below: number | null; above: number | null }): [string, string] {
  switch (v.kind) {
    case "max": return [`${num(w)} is your new max`, `${num(v.prev)} held it until now.`];
    case "most": return [`Your most at ${num(w)}`, `It was ${v.prev}, on ${dateLong(v.t)}.`];
    case "tie": return [`Level with your most at ${num(w)}`, `You also got ${reps(n)} on ${dateLong(v.t)}.`];
    case "short": return [`${v.by} short of your most at ${num(w)}`, `You got ${reps(v.most)} on ${dateLong(v.t)}.`];
    case "first": return [`First time at ${num(w)}`, near.below && near.above ? `The nearest you have lifted are ${num(near.below)} and ${num(near.above)}.` : ""];
  }
}

/** Standing in front of the bar: the way up to today's weight, one step at a time, then where the set stands. */
export function rack(el: HTMLElement, o: RackOptions) {
  let { lift, w, unit } = o, done = o.done ?? 0, got: number | null = null, way: WarmUp = { rungs: [], from: null };
  const end = Math.max(...o.lifts.map((l) => l.sessions.at(-1)!.t));
  const near = o.lifts.filter((l) => daysBetween(l.sessions.at(-1)!.t, end) <= RECENT).slice(0, 6);
  el.classList.add("rack");
  el.innerHTML = `<div class="pick" role="group" aria-label="Lift"></div>
    <div class="now"><div class="dial"><button type="button" data-by="-1" aria-label="Lighter"></button><label><span class="sr">Today's weight, ${unit}</span><input inputmode="decimal" autocomplete="off" maxlength="6"><i>${unit}</i></label><button type="button" data-by="1" aria-label="Heavier"></button></div>
      <p class="knows"></p><div class="live"><div class="cap" aria-live="polite"><p class="is"></p><p class="on"></p></div><div class="ironbox"></div></div>
      <button class="btn next" type="button"></button></div>
    <div class="way"><h3></h3><p class="small src"></p><ol></ol></div>
    <div class="got"><h3></h3><div class="reps" role="group"></div><div class="verdict" aria-live="polite" hidden></div></div>
    <div class="met"><h3></h3><ul></ul></div>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const input = q<HTMLInputElement>("input"), box = q(".ironbox"), next = q<HTMLButtonElement>(".next");
  const known = (m: Reign | null) => (m ? `your max on ${dateLong(lift.sessions[m.from]!.t)}` : "");
  const best = () => lift.sessions.at(-1)!.best;
  const loads = () => [...way.rungs.map((r) => r.w), w];

  let ratio = 0;
  const bar = () => {
    const now = loads()[done]!, r = box.clientWidth < 520 ? 2.85 : 3.9;
    ratio = r;
    box.innerHTML = iron(now, { gear: lift.gear, unit, top: Math.max(w, ...lift.sessions.map((s) => s.top)), big: true, ratio: r });
    el.style.setProperty("--plate", css(metal(now / best())));
  };
  /** Everything about where you are on the way up. */
  const step = () => {
    const all = loads(), now = all[done]!, last = done === all.length - 1, r = way.rungs[done];
    q(".is").textContent = last ? `Now ${num(now)}, your set` : `Now ${num(now)} × ${r!.reps}`;
    q(".on").textContent = move(lift, done ? all[done - 1]! : null, now, unit);
    next.hidden = !way.rungs.length;
    next.textContent = last ? "Start over" : `Done, next is ${num(all[done + 1]!)}`;
    next.className = `btn next${last ? " line" : " go"}`;
    el.querySelectorAll<HTMLElement>(".way li").forEach((li, i) => { li.classList.toggle("past", i < done); li.firstElementChild!.setAttribute("aria-current", i === done ? "step" : "false"); });
    bar();
  };
  const verdict = () => {
    const v = q(".verdict");
    el.querySelectorAll(".reps button").forEach((b) => b.setAttribute("aria-pressed", String(+b.textContent! === got)));
    v.hidden = got === null;
    if (got === null) return;
    const j = judge(lift, w, got), [big, small] = said(j.verdict, w, got, neighbors(lift, w));
    v.className = `verdict${j.verdict.kind === "max" || j.verdict.kind === "most" ? " up" : ""}`;
    v.innerHTML = `<b>${big}</b><span>${small} ${got > 1 ? `Worth about ${num(Math.round(j.single))} for one rep.` : ""} Your best right now is ${num(Math.round(j.best))}.</span>`;
  };
  const about = () => {
    const seen = meetings(lift, w), side = neighbors(lift, w), load = plates(w, unit), top = Math.max(...lift.sessions.map((s) => s.top)), share = Math.round((w / best()) * 100), reign = lift.reigns.find((r) => r.w === w);
    q(".knows").innerHTML = lift.gear === "barbell" && load.rest ? `Your plates can't make ${num(w)}. The closest is ${num(loadable(w, unit, lift.gear))}.`
      : w > top ? `You have never lifted this. Your max is ${num(top)}.`
      : reign && reign.until === null ? `Your max, ${dateLong(lift.sessions[reign.from]!.t)}.`
      : `${share}% of your best.${reign && !reign.start ? ` It was your max on ${dateLong(lift.sessions[reign.from]!.t)}.` : ""}`;
    q(".met h3").textContent = seen.length ? `Last times at ${num(w)}` : `Nothing at ${num(w)} yet`;
    q(".met ul").innerHTML = seen.length ? seen.map((m) => { const r = m.sets.find((s) => s.rpe !== null)?.rpe; return `<li><span>${dateLong(m.t)}</span><b>${m.sets.map((s) => s.reps).join(", ")}</b><span>${m.sets.length > 1 ? "reps" : m.sets[0]!.reps === 1 ? "rep" : "reps"}${r ? `, RPE ${r}` : ""}</span></li>`; }).join("")
      : [side.below, side.above].filter((x): x is number => x !== null).map((x) => { const m = meetings(lift, x, 1)[0]!; return `<li><button type="button" data-to="${x}">${num(x)}</button><b>${m.sets.map((s) => s.reps).join(", ")}</b><span>on ${dateShort(m.t)}</span></li>`; }).join("");
    q(".got h3").textContent = `How many reps at ${num(w)}?`;
    q(".reps").setAttribute("aria-label", `Reps at ${num(w)}`);
  };
  const steps = () => {
    way = warmUp(lift, w, unit);
    done = Math.min(done, way.rungs.length);
    const all = loads();
    q(".way h3").textContent = way.rungs.length ? `The way up to ${num(w)}` : `Straight to ${num(w)}`;
    q(".src").textContent = way.from ? (way.from.top === w ? `Copied from ${dateLong(way.from.t)}, your last logged warm-up to ${num(w)}.` : `Copied from ${dateLong(way.from.t)}, your warm-up to ${num(way.from.top)}.`)
      : way.rungs.length ? `No warm-up near this weight in the last year of your log. These steps are ours: ${lift.gear === "barbell" ? "the bar, then" : "from"} ${Math.round((way.rungs.find((r) => r.w > w * 0.4)?.w ?? w) / w * 100)}% to ${Math.round((way.rungs.at(-1)!.w / w) * 100)}% of ${num(w)}.` : "This is light enough to start with.";
    q(".way ol").innerHTML = all.map((x, i) => {
      const r = way.rungs[i];
      return `<li><button type="button" data-step="${i}" style="--c:${css(metal(x / best()))}"><i aria-hidden="true"></i><b>${num(x)}</b><span class="x">${r ? `× ${r.reps}` : "today"}</span><span class="do">${move(lift, i ? all[i - 1]! : null, x, unit)}</span><span class="was">${r ? known(r.max) : ""}</span></button></li>`;
    }).join("");
  };
  const chips = () => {
    const shown = near.includes(lift) ? near : [lift, ...near.slice(0, 5)], rest = o.lifts.filter((l) => !shown.includes(l));
    q(".pick").innerHTML = shown.map((l) => `<button type="button" class="chip" data-ex="${esc(l.ex)}" aria-pressed="${l === lift}">${esc(plain(l.title))}</button>`).join("")
      + (rest.length ? `<select class="chip" aria-label="Another lift"><option value="">Another lift</option>${rest.map((l) => `<option value="${esc(l.ex)}">${esc(plain(l.title))}</option>`).join("")}</select>` : "");
  };
  const wide = () => { input.classList.toggle("long", input.value.length > 4); input.style.width = `${Math.max(1.4, input.value.replace(/\D/g, "").length * 0.61 + (/[.,]/.test(input.value) ? 0.26 : 0))}em`; };
  const all = () => { input.value = String(w); wide(); steps(); about(); verdict(); step(); };
  const set = (v: number) => {
    v = Math.round(Math.max(1, Math.min(2000, v)) * 100) / 100;
    if (!Number.isFinite(v)) { input.value = String(w); return; }
    if (v !== w) { w = v; done = 0; got = null; }
    all(); o.changed?.(lift, w, done);
  };
  const go = (i: number) => { done = i; step(); o.changed?.(lift, w, done); };
  const swap = (ex: string) => { const l = o.lifts.find((x) => x.ex === ex); if (!l) return; lift = l; w = lately(l); done = 0; got = null; chips(); all(); o.changed?.(lift, w, done); };

  q(".reps").innerHTML = Array.from({ length: 12 }, (_, i) => `<button type="button" aria-pressed="false">${i + 1}</button>`).join("");
  q(".pick").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("button[data-ex]"); if (b) { swap(b.dataset.ex!); q(".pick [aria-pressed=true]").focus({ preventScroll: true }); } });
  q(".pick").addEventListener("change", (e) => swap((e.target as HTMLSelectElement).value));
  q(".way ol").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-step]"); if (b) go(+b.dataset.step!); });
  q(".met ul").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-to]"); if (b) set(+b.dataset.to!); });
  q(".reps").addEventListener("click", (e) => { const b = (e.target as Element).closest("button"); if (b) { const n = +b.textContent!; got = got === n ? null : n; verdict(); } });
  next.addEventListener("click", () => go(done === way.rungs.length ? 0 : done + 1));
  input.addEventListener("input", wide);
  input.addEventListener("focus", () => input.select());
  input.addEventListener("change", () => set(parseFloat(input.value.replace(",", "."))));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); nudge(e.key === "ArrowUp" ? 1 : -1); } });
  /** One notch: the smallest pair of plates, or the next pin or dumbbell. */
  const nudge = (by: number) => { const s = lift.gear === "barbell" ? 2 * Math.min(...kit(unit).plates) : unit === "lb" ? 5 : 2.5; set(by > 0 ? (Math.floor(w / s + 1e-6) + 1) * s : (Math.ceil(w / s - 1e-6) - 1) * s); };
  let hold = 0;
  const free = () => { clearTimeout(hold); hold = 0; };
  el.querySelectorAll<HTMLElement>("[data-by]").forEach((b) => {
    const by = +b.dataset.by!;
    b.addEventListener("click", () => nudge(by));
    b.addEventListener("pointerdown", () => { free(); const more = () => { nudge(by); hold = window.setTimeout(more, 90); }; hold = window.setTimeout(more, 450); });
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, free);
  });
  const watch = new ResizeObserver(() => { if ((box.clientWidth < 520 ? 2.85 : 3.9) !== ratio) bar(); });
  chips(); all(); watch.observe(box);
  return { end: () => { free(); watch.disconnect(); } };
}
