import { demoLog } from "../src/core/demo.ts";
import { buildLifts, coolDays, isOld, median, stories, wayUp } from "../src/core/lives.ts";
import { chapters } from "../src/core/chapters.ts";
import { dateLong } from "../src/core/units.ts";
const log = demoLog(), lifts = buildLifts(log, "lb");
console.log(log.length, "workouts", dateLong(log[0]!.t), dateLong(log.at(-1)!.t));
for (const l of lifts) {
  console.log("\n" + l.title, l.gear, l.sessions.length, "maxes", l.reigns.map((r) => `${r.w}x${r.reps}${r.start ? "*" : ""}@${dateLong(l.sessions[r.from]!.t)}`).join("  "));
  const i = l.sessions.length - 1;
  console.log("  last", dateLong(l.sessions[i]!.t), "best", l.sessions[i]!.best.toFixed(0), wayUp(l).map((s) => `${s.set.w}x${s.set.reps} ${s.set.role} ${(s.set.heat * 100).toFixed(0)}% ${isOld(s.max, i) ? "MAX " + dateLong(l.sessions[s.max.from]!.t) + " x" + s.max.reps : ""}`).join(" | "));
  console.log("  cool", median(coolDays(l)));
}
for (const s of stories(lifts).slice(0, 5)) console.log(s.score.toFixed(0), s.lift.title, s.reign.w, "x", s.reign.reps, dateLong(s.then.t), "->", dateLong(s.now.t), "x", s.set.reps, "top", s.now.top);
const b = lifts.find((l) => l.ex === "bench")!;
let n = 0; b.sessions.forEach((s, i) => { const c = chapters(b, i); if (c.length) { n++; if (i > b.sessions.length - 40) console.log(dateLong(s.t), JSON.stringify(c)); } });
console.log(n, "of", b.sessions.length);
