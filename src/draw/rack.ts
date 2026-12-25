import { isOld, type Lift, type Reign } from "../core/lives.ts";
import { change, judge, meetings, neighbors, type Verdict, type WarmUp, warmUp } from "../core/rack.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, dateNear, daysBetween, kit, nextLoad, num, plates } from "../core/units.ts";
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
  /** Weight and step of every lift that was open before. */
  kept?: Map<string, { w: number; done: number }>;
  changed?: (lift: Lift, w: number, done: number) => void;
}
const list = (a: number[]) => (a.length > 1 ? `${a.slice(0, -1).map(num).join(", ")} and ${num(a.at(-1)!)}` : num(a[0]!));
const RECENT = 60;
/** Where to start: the heaviest weight of the last day that went for three reps or more. A single is no plan for today. */
export const lately = (lift: Lift) => { const s = lift.sessions.at(-1)!, work = s.sets.filter((x) => x.reps >= 3).map((x) => x.w); return work.length ? Math.max(...work) : s.top; };

/** What to do to the bar between two loads, one side. */
function move(lift: Lift, from: number | null, to: number, unit: Unit): string {
  if (lift.gear === "dumbbell") return `${num(to)} ${unit} dumbbells`;
  if (lift.gear === "other") return from === null ? `Use ${num(to)} ${unit}` : `${to > from ? "Up" : "Down"} to ${num(to)}`;
  if (lift.gear !== "barbell") return from === null ? `Set it to ${num(to)}` : `${to > from ? "Up" : "Down"} to ${num(to)}`;
  const now = plates(to, unit), short = now.rest ? `, makes ${num(to - now.rest)}` : "";
  if (to < kit(unit).bar) return "Lighter than your bar";
  if (!now.side.length) return `Just the bar${short}`;
  if (from === null) return `${list(now.side)} on each side${short}`;
  const { off, on } = change(plates(from, unit).side, now.side);
  return [off.length ? `${list(off)} off` : "", on.length ? `${list(on)} on` : ""].filter(Boolean).join(", ") + (off.length || on.length ? `, each side${short}` : `Same load${short}`);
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

/** An answer below the edge of the screen looks like no answer. Moves the page only as far as it has to. */
const reveal = (e: HTMLElement) => e.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

/** Standing in front of the bar: the way up to today's weight, one step at a time, then where the set stands. */
export function rack(el: HTMLElement, o: RackOptions) {
  let { lift, w, unit } = o, done = o.done ?? 0, got: number | null = null, more = false, way: WarmUp = { rungs: [], from: null };
  const kept = o.kept ?? new Map<string, { w: number; done: number }>(), tell = () => { kept.set(lift.ex, { w, done }); o.changed?.(lift, w, done); };
  const end = Math.max(...o.lifts.map((l) => l.sessions.at(-1)!.t));
  const near = o.lifts.filter((l) => daysBetween(l.sessions.at(-1)!.t, end) <= RECENT).slice(0, 6);
  el.classList.add("rack");
  el.innerHTML = `<div class="pick" role="group" aria-label="Lift"></div><div class="side">
    <div class="now"><div class="dial"><span class="to">Working up to</span><button type="button" data-by="-1" aria-label="Lighter"></button><label><span class="sr">Today's weight, ${unit}</span><input inputmode="decimal" autocomplete="off" maxlength="6"><i>${unit}</i></label><button type="button" data-by="1" aria-label="Heavier"></button></div>
      <p class="knows"></p><div class="live"><div class="cap" aria-live="polite"><p class="is"></p><p class="on"></p></div><div class="ironbox"></div></div><div class="up" aria-hidden="true"></div>
      <button class="btn next" type="button"></button></div>
    <p class="small then"></p><div class="got"><h3></h3><p class="small">Tap your reps to compare them with your log. Nothing is saved here.</p><div class="reps" role="group"></div><div class="verdict" aria-live="polite" hidden></div></div></div>
    <div class="side"><div class="way"><h3></h3><p class="small src"></p><ol></ol></div>
    <div class="met"><h3></h3><ul></ul></div></div>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const input = q<HTMLInputElement>("input"), box = q(".ironbox"), next = q<HTMLButtonElement>(".next");
  const known = (m: Reign | null) => (m ? `your max ${m.until === null ? "since" : "on"} <span class="nw">${dateLong(lift.sessions[m.from]!.t)}</span>` : "");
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
    q(".is").textContent = last ? num(now) : `${num(now)} × ${r!.reps}`;
    q(".on").innerHTML = `${last ? "<b>Your set.</b> " : ""}${move(lift, done ? all[done - 1]! : null, now, unit)}`;
    // The question about the set waits for the set.
    q(".got").hidden = !last; q(".then").hidden = last;
    next.hidden = !way.rungs.length;
    next.textContent = last ? "Start over" : `Done, next is ${num(all[done + 1]!)}`;
    next.className = `btn next${last ? " line" : " go"}`;
    q(".up").innerHTML = all.length > 1 ? all.map((x, i) => `<i class="${i < done ? "past" : i === done ? "here" : ""}" style="--c:${css(metal(x / best()))}"></i>`).join("") : "";
    el.querySelectorAll<HTMLElement>(".way li").forEach((li, i) => { li.classList.toggle("past", i < done); li.firstElementChild!.setAttribute("aria-current", i === done ? "step" : "false"); });
    bar();
  };
  const verdict = () => {
    const v = q(".verdict");
    el.querySelectorAll(".reps button").forEach((b) => b.setAttribute("aria-pressed", String(+b.textContent! === got)));
    v.hidden = got === null;
    if (got === null) return;
    const j = judge(lift, w, got), [big, small] = said(j.verdict, w, got, neighbors(lift, w));
    v.className = `verdict${j.verdict.kind === "max" || j.verdict.kind === "most" ? " new" : ""}`;
    v.innerHTML = `<b>${big}</b><span>${small} ${got > 1 ? `Worth about ${num(Math.round(j.single))} for one rep. Your last twelve weeks point to about ${num(Math.round(j.best))}.` : `Your last twelve weeks point to about ${num(Math.round(j.best))} for one rep.`}</span>`;
  };
  const about = () => {
    const seen = meetings(lift, w), side = neighbors(lift, w), load = plates(w, unit), top = Math.max(...lift.sessions.map((s) => s.top)), share = Math.round((w / best()) * 100), reign = lift.reigns.find((r) => r.w === w);
    q(".knows").innerHTML = lift.gear === "barbell" && load.rest ? `Your plates can't make ${num(w)}. They make ${num(nextLoad(w, unit, lift.gear, -1))}${nextLoad(w, unit, lift.gear, 1) > w ? ` or ${num(nextLoad(w, unit, lift.gear, 1))}` : ""}.`
      : lift.gear === "barbell" && w < kit(unit).bar ? `Your bar alone is ${num(kit(unit).bar)}.`
      : w > top ? `You have never lifted this. Your ${lift.reigns.at(-1)!.start ? "heaviest" : "max"} is ${num(top)}.`
      : reign && reign.until === null ? `Your ${reign.start ? "heaviest" : "max"} since ${dateLong(lift.sessions[reign.from]!.t)}.`
      : `${reign && !reign.start ? `Your max on ${dateLong(lift.sessions[reign.from]!.t)}. ` : ""}About ${share}% of your best now.`;
    q(".met h3").textContent = seen.length ? `Last times at ${num(w)}` : `Nothing at ${num(w)} yet`;
    q(".met ul").innerHTML = seen.length ? seen.map((m) => { const r = m.sets.find((s) => s.rpe !== null)?.rpe; return `<li><span>${dateLong(m.t)}</span><b>${m.sets.map((s) => s.reps).join(", ")}</b><span>${m.sets.length > 1 ? "reps" : m.sets[0]!.reps === 1 ? "rep" : "reps"}${r ? `, RPE ${r}` : ""}</span></li>`; }).join("")
      : [side.below, side.above].filter((x): x is number => x !== null).map((x) => { const m = meetings(lift, x, 1)[0]!; return `<li><button type="button" data-to="${x}">${num(x)}</button><b>${m.sets.map((s) => s.reps).join(", ")}</b><span>${m.sets.length === 1 && m.sets[0]!.reps === 1 ? "rep" : "reps"} on ${dateNear(m.t, end)}</span></li>`; }).join("");
    q(".then").textContent = `After ${num(w)} you tap your reps here and see how they compare with your log.`;
    q(".got h3").textContent = `How did ${num(w)} go?`;
    q(".reps").setAttribute("aria-label", `Reps at ${num(w)}`);
  };
  const steps = () => {
    way = warmUp(lift, w, unit);
    done = Math.min(done, way.rungs.length);
    const all = loads();
    q(".way h3").textContent = way.rungs.length ? `The way up to ${num(w)}` : `Straight to ${num(w)}`;
    const old = way.rungs.filter((r) => isOld(r.max, lift.sessions.length - 1)).length;
    const share = (r: { w: number }) => Math.round((r.w / w) * 100), after = way.rungs.slice(lift.gear === "barbell" ? 1 : 0);
    q(".src").textContent = way.from ? `Copied from ${dateLong(way.from.t)}, when you worked up to ${num(way.from.top)}.${way.fitted ? " Changed to fit your plates." : ""}`
      : way.rungs.length ? `No warm-up near this weight in the last year of your log, so Old Max worked these steps out: ${[lift.gear === "barbell" ? "the bar" : "", after.length > 1 ? `${share(after[0]!)}% to ${share(after.at(-1)!)}% of ${num(w)}` : after.length ? `${share(after[0]!)}% of ${num(w)}` : ""].filter(Boolean).join(", then ")}.${old ? ` ${old === 1 ? "One of them is an old max of yours" : `${old} of them are old maxes of yours`}.` : ""}` : "This is light enough to start with.";
    q(".way ol").classList.toggle("long", all.some((x) => num(x).length > 3));
    q(".way ol").innerHTML = all.map((x, i) => {
      const r = way.rungs[i];
      return `<li><button type="button" data-step="${i}" style="--c:${css(metal(x / best()))}"><i aria-hidden="true"></i><b>${num(x)}</b><span class="x">${r ? `× ${r.reps}` : "today"}</span><span class="do">${move(lift, i ? all[i - 1]! : null, x, unit)}</span><span class="was">${r?.past ? `you passed it on <span class="nw">${dateLong(r.past)}</span>` : r ? known(r.max) : ""}</span></button></li>`;
    }).join("");
  };
  const chips = () => {
    const shown = near.includes(lift) ? near : [lift, ...near.slice(0, 5)], rest = o.lifts.filter((l) => !shown.includes(l));
    q(".pick").innerHTML = shown.map((l) => `<button type="button" class="chip" data-ex="${esc(l.ex)}" aria-pressed="${l === lift}">${esc(plain(l.title))}</button>`).join("")
      + (rest.length ? `<select class="chip" aria-label="Another lift"><option value="">Another lift</option>${rest.map((l) => `<option value="${esc(l.ex)}">${esc(plain(l.title))}</option>`).join("")}</select>` : "");
  };
  const wide = () => { input.classList.toggle("long", input.value.length > 4); input.style.width = `${Math.max(1.4, input.value.replace(/\D/g, "").length * 0.61 + 0.12 + (/[.,]/.test(input.value) ? 0.26 : 0))}em`; };
  /** Twelve buttons, or thirty when this weight is one for long sets. */
  const count = () => {
    const most = Math.max(0, ...lift.sessions.flatMap((s) => s.sets.filter((x) => x.w === w).map((x) => x.reps))), long = more || most > 10;
    q(".reps").innerHTML = Array.from({ length: long ? 30 : 11 }, (_, i) => `<button type="button" aria-pressed="false">${i + 1}</button>`).join("") + (long ? "" : `<button type="button" class="more" aria-label="More than 11 reps">12+</button>`);
  };
  const all = () => { input.value = String(w); wide(); steps(); about(); count(); verdict(); step(); };
  const set = (v: number) => {
    v = Math.round(Math.max(1, Math.min(2000, v)) * 100) / 100;
    if (!Number.isFinite(v)) { input.value = String(w); return; }
    if (v !== w) {
      // Another weight halfway up keeps the bar as it is loaded now, as long as the new way still passes it. Before the first step nothing is done yet.
      const on = done ? loads()[done]! : 0, last = done > 0 && done === way.rungs.length, near = Math.abs(v - w) <= w * 0.12;
      w = v; got = null; steps();
      done = last ? (near ? way.rungs.length : 0) : on < v ? Math.max(0, way.rungs.filter((r) => r.w <= on).length - 1) : 0;
    }
    all(); tell();
  };
  const go = (i: number) => { done = i; step(); tell(); };
  const swap = (ex: string) => { const l = o.lifts.find((x) => x.ex === ex); if (!l) return; const was = kept.get(l.ex); lift = l; w = was?.w ?? lately(l); done = was?.done ?? 0; got = null; more = false; chips(); all(); tell(); };

  q(".pick").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("button[data-ex]"); if (b) { swap(b.dataset.ex!); q(".pick [aria-pressed=true]").focus({ preventScroll: true }); } });
  q(".pick").addEventListener("change", (e) => swap((e.target as HTMLSelectElement).value));
  q(".way ol").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-step]"); if (b) go(+b.dataset.step!); });
  q(".met ul").addEventListener("click", (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-to]"); if (b) set(+b.dataset.to!); });
  q(".reps").addEventListener("click", (e) => { const b = (e.target as Element).closest("button"); if (b?.className === "more") { more = true; count(); verdict(); q(".reps button:nth-child(12)").focus({ preventScroll: true }); } else if (b) { const n = +b.textContent!; got = got === n ? null : n; verdict(); if (got !== null) reveal(q(".verdict")); } });
  // The second tap of a double tap is not a second set.
  let tapped = -Infinity;
  next.addEventListener("click", (e) => { if (e.timeStamp - tapped < 400) return; tapped = e.timeStamp; if (done < way.rungs.length) { go(done + 1); if (done === way.rungs.length) reveal(q(".reps")); return; } got = null; verdict(); go(0); });
  input.addEventListener("input", wide);
  input.addEventListener("focus", () => input.select());
  // "1,000" is a thousand, "82,5" is eighty-two and a half.
  input.addEventListener("change", () => { const t = input.value.trim(); set(parseFloat(/^\d{1,3}(,\d{3})+$/.test(t) ? t.replaceAll(",", "") : t.replace(",", "."))); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); nudge(e.key === "ArrowUp" ? 1 : -1); } });
  /** One notch: the next weight these plates can make, or the next pin or dumbbell. */
  const nudge = (by: number) => set(nextLoad(w, unit, lift.gear, by > 0 ? 1 : -1));
  let hold = 0;
  const free = () => { clearTimeout(hold); hold = 0; };
  el.querySelectorAll<HTMLElement>("[data-by]").forEach((b) => {
    const by = +b.dataset.by!;
    b.addEventListener("click", () => nudge(by));
    b.addEventListener("pointerdown", () => { free(); const more = () => { nudge(by); hold = window.setTimeout(more, 90); }; hold = window.setTimeout(more, 450); });
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, free);
  });
  const watch = new ResizeObserver(() => { if ((box.clientWidth < 520 ? 2.85 : 3.9) !== ratio) bar(); });
  chips(); all(); kept.set(lift.ex, { w, done }); watch.observe(box);
  return { end: () => { free(); watch.disconnect(); } };
}
