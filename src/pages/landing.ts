import { demoLog } from "../core/demo.ts";
import { biography, buildLifts } from "../core/lives.ts";
import { dateLong, daysBetween, num, span } from "../core/units.ts";
import { dayCard, days, strip } from "../draw/days.ts";
import { field } from "../draw/field.ts";
import { css } from "../draw/heat.ts";
import { iron } from "../draw/iron.ts";
import { ladder, oldOnes, thenNow } from "../draw/ladder.ts";
import { story } from "../draw/story.ts";
import { facts } from "../words.ts";
import measured from "../../results/logs.json";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const log = demoLog(), unit = "lb" as const, lifts = buildLifts(log, unit), bench = lifts.find((l) => l.ex === "bench")!, end = bench.sessions.length - 1;
const COUNT = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

story($("story"), { lift: bench, w: 185, unit, page: [$("top")], tag: "Sample log.", play: true, lead: $("story").querySelector(".lead")!.innerHTML });

$("n-sets").textContent = COUNT[bench.sessions[end]!.sets.length]!;
$("n-max").textContent = String(bench.reigns.filter((r) => !r.start).length);
$("n-old").textContent = COUNT[oldOnes(bench, end)]!;
const rungs = ladder($("ladder"), { lift: bench, i: end, unit });
thenNow($("switch"), "On Dec 22", rungs.show);

const bio = (w: number) => {
  $("bio-w").textContent = num(w);
  $("bio").innerHTML = facts(bench, biography(bench, w)!).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
};
const chart = field($("chart"), { lift: bench, unit, sel: 185, pick: (w) => { bio(w); $("summer-note").textContent = ""; } });
bio(185);
$("play").addEventListener("click", () => { $("summer-note").textContent = ""; chart.play(); });
$("summer").addEventListener("click", () => {
  // The longest break in the log, and the heaviest old max he had used on both sides of it.
  const ss = bench.sessions, gap = ss.slice(1).reduce((g, _, i) => (daysBetween(ss[i]!.t, ss[i + 1]!.t) > daysBetween(ss[g]!.t, ss[g + 1]!.t) ? i : g), 0);
  const a = ss[gap]!, b = ss[gap + 1]!, r = bench.reigns.filter((k) => k.until !== null && k.from <= gap).at(-1)!;
  const low = ss.slice(gap + 1, gap + 14).reduce((m, s) => (s.best < m.best ? s : m), b);
  chart.pick(r.w);
  chart.play(Math.max(0, (a.t - ss[0]!.t) / (ss.at(-1)!.t - ss[0]!.t) - 0.08), 2600);
  $("summer-note").textContent = `${span(daysBetween(a.t, b.t))} without a bench. ${num(r.w)} was ${Math.round((r.w / a.best) * 100)}% of his best before it and ${Math.round((r.w / low.best) * 100)}% on ${dateLong(low.t)}.`;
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
const RPE = Object.entries(measured.rpe as Record<string, { mean: number }>), HEAT = [0.6, 0.78, 0.9, 1];
$("felt").innerHTML = RPE.map(([k, v], i) => `<div><b>${v.mean.toFixed(1)}</b><i style="height:${v.mean * 11}px;background:${css(markDark(HEAT[i]!))}"></i>${k}</div>`).join("");
function markDark(h: number) { return h >= 1 ? ([240, 90, 34] as const) : h >= 0.9 ? ([184, 78, 42] as const) : h >= 0.78 ? ([140, 92, 72] as const) : ([122, 107, 99] as const); }

const lastIron = $("last-iron");
new ResizeObserver(() => { lastIron.innerHTML = iron(245, { gear: "barbell", unit, big: true, ratio: lastIron.clientWidth < 640 ? 2.85 : 4.3 }); }).observe(lastIron);
