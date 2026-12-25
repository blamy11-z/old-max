import { demoLog } from "../core/demo.ts";
import { biography, buildLifts } from "../core/lives.ts";
import { dateLong, daysBetween, num, span } from "../core/units.ts";
import { dayCard, days, strip } from "../draw/days.ts";
import { field } from "../draw/field.ts";
import { iron } from "../draw/iron.ts";
import { rack } from "../draw/rack.ts";
import { story } from "../draw/story.ts";
import { facts, his, pointed } from "../words.ts";
import measured from "../../results/logs.json";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const log = demoLog(), unit = "lb" as const, lifts = buildLifts(log, unit), bench = lifts.find((l) => l.ex === "bench")!;

story($("story"), { lift: bench, w: 185, unit, page: [$("top")], tag: "Our sample lifter,", who: "Walt", play: true, title: $("story").querySelector("h1")!.innerHTML, lead: $("story").querySelector(".lead")!.innerHTML, acts: $("story").querySelector(".acts")!.outerHTML });

rack($("rack"), { lifts: [...lifts].sort((a, b) => b.sessions.at(-1)!.t - a.sessions.at(-1)!.t || b.sessions.length - a.sessions.length), lift: bench, w: 225, unit });

$("n-max").textContent = String(bench.reigns.filter((r) => !r.start).length);

const bio = (w: number) => {
  $("bio-w").textContent = num(w);
  $("bio").innerHTML = facts(bench, biography(bench, w)!).map(([k, v]) => `<div><dt>${his(k)}</dt><dd>${his(v)}</dd></div>`).join("");
};
const note = $("summer-note"), color = note.textContent!;
const chart = field($("chart"), { lift: bench, unit, sel: 185, his: true, clear: document.querySelector<HTMLElement>("#field .lead2")!, pick: (w) => { bio(w); note.textContent = color; }, point: (s) => { note.textContent = s ? pointed(s) : color; } });
bio(185);
$("play").addEventListener("click", () => { note.textContent = color; chart.play(); });
$("summer").addEventListener("click", () => {
  // The longest break in the log, and the heaviest max that had already cooled before it.
  const ss = bench.sessions, gap = ss.slice(1).reduce((g, _, i) => (daysBetween(ss[i]!.t, ss[i + 1]!.t) > daysBetween(ss[g]!.t, ss[g + 1]!.t) ? i : g), 0);
  const a = ss[gap]!, b = ss[gap + 1]!, r = bench.reigns.filter((k) => k.until !== null && k.until <= gap && !k.start).at(-1)!;
  const low = ss.slice(gap + 1, gap + 14).reduce((m, s) => (s.best < m.best ? s : m), b);
  chart.pick(r.w);
  chart.play(Math.max(0, (a.t - ss[0]!.t) / (ss.at(-1)!.t - ss[0]!.t) - 0.08), 2600);
  note.textContent = `${span(daysBetween(a.t, b.t))} without a bench. ${num(r.w)} was ${Math.round((r.w / a.best) * 100)}% of his best before it and ${r.w >= low.best ? "as good as a max" : `${Math.round((r.w / low.best) * 100)}%`} on ${dateLong(low.t)}.`;
});

// Every workout, with what changed in it.
const list = days(log, lifts), line = strip($<HTMLCanvasElement>("days"), list, (i) => show(i));
let at = list.length - 1;
function show(i: number) {
  at = Math.max(2, Math.min(list.length - 1, i));
  dayCard($("day"), list[at]!, unit);
  $<HTMLButtonElement>("prev").disabled = at < 3; $<HTMLButtonElement>("next").disabled = at === list.length - 1;
  line.show(at);
}
$("prev").addEventListener("click", () => show(at - 1));
$("next").addEventListener("click", () => show(at + 1));
show(at);

$("discs").innerHTML = Array.from({ length: measured.people }, (_, i) => `<span${i < measured.peopleWithCooledMax ? "" : ' class="no"'}></span>`).join("");

const lastIron = $("last-iron");
new ResizeObserver(() => { lastIron.innerHTML = iron(245, { gear: "barbell", unit, big: true, ratio: lastIron.clientWidth < 640 ? 2.85 : 4.3 }); }).observe(lastIron);
