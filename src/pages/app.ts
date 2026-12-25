import { FileError, readHevyCsv } from "../core/csv.ts";
import { DEMO_NAME, demoLog } from "../core/demo.ts";
import { biography, buildLifts, isOld, type Lift, setWarmLine, stories, WARM, warmLine } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { across, BARS, dateLong, daysBetween, kit, num, PLATES, setKit, span } from "../core/units.ts";
import { type Day, dayCard, days, strip } from "../draw/days.ts";
import { field } from "../draw/field.ts";
import { chip, css, mark } from "../draw/heat.ts";
import { iron } from "../draw/iron.ts";
import { ladder, thenNow, thumb } from "../draw/ladder.ts";
import { lately, rack } from "../draw/rack.ts";
import { story } from "../draw/story.ts";
import { HevyDown, type Log, NotAllowed, type Progress, SignedOut, sync } from "../hevy/api.ts";
import { disconnect, net, note, onLeft, signed } from "../hevy/session.ts";
import { forget, load, save } from "../hevy/store.ts";
import { esc, facts, plain, pointed } from "../words.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $("view"), bar = $("bar"), status = $("status");
const UNIT = "old-max-unit", GYM = "old-max-gym";
const FRESH_FOR = 10 * 60_000;

let log: Log | null = null, unit: Unit = "lb", lifts: Lift[] = [], all: Day[] = [], open = 0, stops: (() => void)[] = [], busy = false;

/* ---------- small helpers ---------- */
const html = (el: HTMLElement, s: string) => { el.innerHTML = s; return el; };
const find = <T extends HTMLElement>(s: string, from: ParentNode = view) => from.querySelector<T>(s)!;
const link = (lift: Lift, w?: number) => (w === undefined ? `#/lift/${encodeURIComponent(lift.ex)}` : `#/max/${encodeURIComponent(lift.ex)}/${w}`);
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;
const title = (t: string) => { document.title = `${t} · Old Max`; };
function tell(text: string, button?: { text: string; go: () => void }) {
  status.hidden = !text;
  html(status, `<span>${esc(text)}</span>${button ? `<button type="button">${esc(button.text)}</button>` : ""}`);
  if (button) find("button", status).addEventListener("click", button.go);
}
const remember = (u: Unit) => { try { localStorage.setItem(UNIT, u); } catch { /* the choice lasts for this tab */ } };
const remembered = (): Unit | null => { try { const u = localStorage.getItem(UNIT); return u === "lb" || u === "kg" ? u : null; } catch { return null; } };

/* ---------- the gym: which bar, which plates, where a warm-up ends ---------- */
interface Gym { lb?: { bar: number; plates: number[] }; kg?: { bar: number; plates: number[] }; warm?: number }
let gym: Gym = {};
function useGym(next: Gym) {
  gym = next;
  setKit("lb", next.lb ?? null); setKit("kg", next.kg ?? null); setWarmLine(next.warm ?? WARM);
}
function recallGym() {
  try {
    const g = JSON.parse(localStorage.getItem(GYM) ?? "{}") as Gym, ok = (u: Unit) => { const k = g[u]; return k && BARS[u].includes(k.bar) && Array.isArray(k.plates) && k.plates.length && k.plates.every((p) => PLATES[u].includes(p)) ? { bar: k.bar, plates: k.plates } : undefined; };
    useGym({ lb: ok("lb"), kg: ok("kg"), warm: typeof g.warm === "number" && g.warm >= 0.6 && g.warm <= 0.9 ? g.warm : undefined });
  } catch { useGym({}); }
}
function keepGym(next: Gym) {
  useGym(next);
  try { localStorage.setItem(GYM, JSON.stringify(next)); } catch { /* it lasts for this tab */ }
}

/* ---------- the log ---------- */
function use(next: Log, keep = false) {
  const day = keep ? all[open]?.id : undefined;
  log = next; unit = remembered() ?? next.unit;
  lifts = buildLifts(next.workouts, unit, next.templates);
  all = days(next.workouts, lifts);
  open = all.findIndex((d) => d.id === day);
  if (open < 0) { open = all.length - 1; while (open > 0 && !all[open]!.lifts.length) open--; }
}
const why = (e: unknown): string =>
  e instanceof SignedOut ? "Hevy signed you out."
  : e instanceof NotAllowed ? "Hevy did not let Old Max read your workouts. Connect again and leave the boxes checked."
  : e instanceof HevyDown ? "Hevy did not answer. Your log here is unchanged."
  : "Something broke while reading Hevy. Your log here is unchanged.";

const sofar = (p: Progress) => (p.total ? `${p.done.toLocaleString("en-US")} of ${many(p.total, "workout")}` : `${many(p.done, "workout")} so far`);
/** `asked` means somebody pressed the button and waits for an answer, even when there is nothing new. */
async function read(first: boolean, asked = false) {
  if (busy) return;
  busy = true;
  try {
    const old = log?.source === "hevy" ? log : null;
    if (first) loading();
    const kin = old ?? (await load());
    const next = await sync(net, kin, (p) => (first ? loading(p) : tell(p.wait ? "Hevy asked us to slow down. Trying again in a minute." : `Reading Hevy: ${sofar(p)}.`)), async (owner) => {
      // Another account means another person. Their log goes before anything of the new one is read.
      if (kin?.source === "hevy" && kin.owner !== owner) { if (!(await forget())) return; log = null; loading(); }
      note("known");
    });
    const kept = await save(next), news = next.workouts.length - (old?.workouts.length ?? 0);
    use(next, !first);
    tell(kept ? (!first && news > 0 ? `${many(news, "new workout")} from Hevy.` : asked ? "Up to date with Hevy." : "") : "This browser would not keep the log. It will be gone when you close the tab.");
    chrome(); route();
  } catch (e) {
    if (!log) door(why(e).replace(" Your log here is unchanged.", " Try again in a minute, or open an export file."));
    else tell(why(e), e instanceof SignedOut || e instanceof NotAllowed ? { text: "Connect again", go: () => location.assign("/api/connect") } : undefined);
  } finally { busy = false; }
}
/** A file can sit on top of a Hevy sign-in, and deleting it has to end that too. */
const isLinked = () => log?.source === "hevy" || !!signed();
async function file(f: File) {
  try {
    if (f.size > 60 * 1024 * 1024) throw new FileError("That file is too big for a Hevy export.");
    const r = readHevyCsv(await f.text());
    if (!r.workouts.length) throw new FileError("There are no workouts in this file.");
    const next: Log = { source: "file", owner: "", name: "", unit: r.pounds ? "lb" : "kg", workouts: r.workouts, templates: {}, synced: Date.now() };
    const kept = await save(next);
    use(next);
    history.replaceState(null, "", "/app");
    tell(!kept ? "This browser would not keep the log. It will be gone when you close the tab." : r.skipped ? `${many(r.skipped, "row")} had no date we could read and ${r.skipped === 1 ? "was" : "were"} left out.` : "");
    chrome(); route();
  } catch (e) {
    door(e instanceof FileError ? e.message : "This file could not be read. Export it from Hevy again and pick the new one.");
  }
}
function pickFile() {
  const i = document.createElement("input");
  i.type = "file"; i.accept = ".csv,text/csv";
  i.addEventListener("change", () => { if (i.files?.[0]) void file(i.files[0]); });
  i.click();
}
async function remove() {
  const linked = isLinked();
  if (linked) {
    try { await disconnect(); } catch { return tell("Hevy is still connected: our server did not answer. Try again in a minute."); }
  }
  const gone = await forget();
  try { localStorage.removeItem(UNIT); localStorage.removeItem(GYM); sessionStorage.removeItem(STOP); } catch { /* nothing was kept */ }
  useGym({});
  log = null; lifts = []; all = [];
  history.replaceState(null, "", "/app");
  tell(""); chrome();
  door(gone ? (linked ? "Done. Old Max is signed out of Hevy and the log is deleted from this browser." : "Done. The log is deleted from this browser.") : "You are signed out, but this browser refused to delete the log. Clear the data of this site in its settings.");
}

/* ---------- top bar ---------- */
function chrome() {
  if (!log) { html(bar, `<a class="name" href="/">Old Max</a><nav aria-label="Main"><a class="text" href="/">What is this?</a></nav>`); return; }
  const mine = log.source !== "sample", first = all[0], from = first ? ` since ${dateLong(first.t)}` : "";
  const who = log.source === "sample" ? `${DEMO_NAME}'s sample log` : log.source === "file" ? "Your export file" : log.name ? `${log.name}'s log` : "Your log";
  html(bar, `<a class="name" href="/">Old Max</a><nav class="main" aria-label="Main" data-overlap-ok><a href="#/today">Today</a><a href="#/">Workouts</a><a href="#/lifts">Lifts</a></nav>
    <details class="menu"><summary>${esc(who)}</summary><div class="drop"><p>${many(all.length, "workout")}${from}. ${log.source === "hevy" ? `Read from Hevy on ${new Date(log.synced).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.` : log.source === "file" ? `Opened on ${dateLong(log.synced)}. It stays in this browser.` : "Walt is made up. His numbers follow a normal three-year program."}</p>
    <div id="units"></div><a class="gym" href="#/gym">My gym <span>${num(kit(unit).bar)} ${unit} bar, ${many(kit(unit).plates.length, "plate size")}</span></a><div class="do" style="display:grid;gap:8px">${log.source === "hevy" ? `<button class="btn" data-do="read" type="button">Read Hevy again</button>` : log.source === "file" ? `<button class="btn" data-do="file" type="button">Open a newer file</button>` : `<a class="btn" href="/app">Open my own log</a>`}${mine ? `<button class="btn line" data-do="ask" type="button">${isLinked() ? "Disconnect and delete" : "Delete this log"}</button>` : ""}</div></div></details>`);
  const menu = find<HTMLDetailsElement>("details", bar), units = $("units"), box = find(".do", bar);
  units.className = "switch";
  html(units, (["lb", "kg"] as Unit[]).map((u) => `<button type="button" data-u="${u}" aria-pressed="${u === unit}">${u === "lb" ? "Pounds" : "Kilograms"}</button>`).join(""));
  thumb(units);
  units.addEventListener("click", (e) => { const u = (e.target as HTMLElement).dataset.u as Unit | undefined; if (!u || u === unit || !log) return; remember(u); use(log, true); chrome(); if (location.hash.startsWith("#/max")) location.hash = location.hash.replace(/^#\/max\/([^/]+).*/, "#/lift/$1"); else { if (location.hash.startsWith("#/today")) history.replaceState(null, "", location.hash.split("/").slice(0, 3).join("/")); route(); } });
  box.addEventListener("click", (e) => {
    const d = (e.target as HTMLElement).dataset.do;
    if (d === "read") { menu.open = false; void read(false, true); }
    if (d === "file") { menu.open = false; pickFile(); }
    if (d === "ask") html(box, `<p>${isLinked() ? "This signs Old Max out of Hevy and deletes the log from this browser. Nothing changes in Hevy." : "This deletes the log from this browser. Your file stays where it is."}</p><button class="btn" data-do="gone" type="button">Yes, delete it</button><button class="btn line" data-do="keep" type="button">Keep it</button>`);
    if (d === "gone") void remove();
    if (d === "keep") chrome();
  });
}
document.addEventListener("click", (e) => { const m = bar.querySelector("details"); if (m?.open && !e.composedPath().includes(m)) m.open = false; });
document.addEventListener("keydown", (e) => { const m = bar.querySelector("details"); if (e.key === "Escape" && m?.open) { m.open = false; m.querySelector("summary")!.focus(); } });

/* ---------- no log yet ---------- */
const clear = () => { stops.forEach((s) => s()); stops = []; };
const LOADS: Record<Unit, number[]> = { lb: [45, 65, 95, 135, 155, 185, 225, 275, 315, 365, 405], kg: [20, 30, 40, 60, 70, 80, 100, 120, 140, 160, 180] };
const barbell = (w: number, u: Unit = "lb") => iron(w, { gear: "barbell", unit: u, big: true, ratio: innerWidth < 640 ? 2.85 : 4.3 });

function door(note = "") {
  clear(); chrome(); title("Open my log");
  html(view, `<section class="door"><div class="say"><h1 class="huge">The bar is empty</h1><p>Load your log and see which old maxes are your warm-up now.</p></div><div class="ironbox">${barbell(45)}</div>
    ${note ? `<p class="note2" role="alert">${esc(note)}</p>` : ""}
    <div class="doors">
      ${signed() ? `<div class="first"><h2>Read my Hevy log</h2><p>This browser is still signed in to Hevy for Old Max.</p><button class="btn" id="again" type="button">Read it now</button><button class="btn line" id="out" type="button">Sign out</button></div>` : `<div class="first"><h2>Connect Hevy</h2><p>You sign in on hevy.com. Old Max can read your workouts and can't change them.</p><a class="btn" href="/api/connect">Connect Hevy</a></div>`}
      <div id="drop"><h2>Open an export file</h2><p>In the Hevy app: Profile, Settings, Export &amp; Import Data, Export Workouts. The file never leaves this device.</p><button class="btn line" id="pick" type="button">Choose the file</button></div>
      <div><h2>Look at Walt's log</h2><p>A made-up lifter with three years of training. Everything works, nothing to sign.</p><a class="btn line" href="/app?log=sample">Open Walt's log</a></div>
    </div></section>`);
  $("pick").addEventListener("click", pickFile);
  document.getElementById("again")?.addEventListener("click", () => void read(true));
  document.getElementById("out")?.addEventListener("click", () => void remove());
  const box = $("drop"), over = (on: boolean) => (e: DragEvent) => { e.preventDefault(); box.classList.toggle("over", on); };
  view.ondragover = over(true); view.ondragleave = over(false);
  view.ondrop = (e) => { over(false)(e); const f = e.dataTransfer?.files[0]; if (f && !log) void file(f); };
}
function loading(p?: Progress) {
  const w = LOADS.lb[Math.floor((p?.share ?? 0) * 10)]!;
  let box = view.querySelector<HTMLElement>(".loading");
  if (!box) {
    clear(); chrome(); title("Reading Hevy");
    html(view, `<section class="door loading"><div class="say"><h1 class="huge">Loading the bar</h1><p class="count" role="status"></p></div><div class="ironbox"></div></section>`);
    box = find(".loading");
  }
  find(".count", box).textContent = p?.wait ? `Hevy asked us to slow down. Trying again in a minute.${p.done ? ` ${sofar(p)}.` : ""}` : p?.done ? sofar(p) : "Asking Hevy for your workouts";
  const iron = find(".ironbox", box);
  if (iron.dataset.w !== String(w)) { iron.dataset.w = String(w); html(iron, barbell(w)); }
}

/* ---------- views ---------- */
async function savePicture(button: HTMLButtonElement, lift: Lift, w: number) {
  const words = button.textContent;
  button.disabled = true; button.textContent = "Drawing";
  try {
    const { picture } = await import("../draw/picture.ts");
    const png = new File([await picture(lift, w, unit)], `old-max-${num(w)}.png`, { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [png] })) await navigator.share({ files: [png] });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(png); a.download = png.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
    }
    button.textContent = "Saved";
  } catch (e) { button.textContent = (e as Error).name === "AbortError" ? words : "Could not draw it"; }
  button.disabled = false;
  setTimeout(() => { button.textContent = words; }, 2600);
}

/** The full-height story of one weight, with the other old maxes of the lift one tap away. */
function hero(box: HTMLElement, lift: Lift, start: number, others: number[], more: string) {
  const end = lift.sessions.length - 1, name = esc(plain(lift.title)), list = [...new Set([...others, start])].sort((a, b) => a - b).slice(-9);
  html(box, `<div class="stage"></div><div class="acts">${list.length > 1 ? `<div class="chain" role="group" aria-label="Other weights that were your max">${list.map((w) => `<button type="button" data-w="${w}">${num(w)}</button>`).join("")}</div>` : ""}${more}<button class="btn line save" type="button">Save as a picture</button></div>`);
  const stage = find(".stage", box), save = find<HTMLButtonElement>(".save", box);
  let w = start, now: { end: () => void } | null = null;
  const show = (next: number, play: boolean) => {
    w = next; now?.end();
    const r = lift.reigns.find((x) => x.w === w);
    const lead = r && r.until === null ? `${name}. Nothing heavier in your log so far.`
      : r && isOld(r, end) ? `${name}. It was the most you could lift for ${span(Math.max(1, daysBetween(lift.sessions[r.from]!.t, lift.sessions[r.until!]!.t)))}. Drag to watch it get lighter.` : `${name}. Drag through every day you lifted it.`;
    now = story(stage, { lift, w, unit, page: [box], level: 1, play, lead, tag: log?.source === "sample" ? "Sample log." : undefined });
    box.querySelectorAll<HTMLButtonElement>(".chain [data-w]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.w! === w)));
  };
  stops.push(() => now?.end());
  box.querySelector(".chain")?.addEventListener("click", (e) => { const v = (e.target as HTMLElement).dataset.w; if (v) show(+v, true); });
  save.addEventListener("click", () => void savePicture(save, lift, w));
  show(start, true);
}
const maxesOf = (lift: Lift) => lift.reigns.filter((r) => !r.start).map((r) => r.w);

function pickStory(): { lift: Lift; w: number; others: number[] } | null {
  const last = all[open]?.id, list = stories(lifts), s = list.find((x) => x.now.wid === last) ?? list[0];
  if (s) return { lift: s.lift, w: s.reign.w, others: maxesOf(s.lift).filter((w) => s.now.sets.some((x) => x.w === w)) };
  const lift = lifts[0], top = lift?.reigns.at(-1);
  return lift && top ? { lift, w: top.w, others: [] } : null;
}

/** The account or the file opened fine, there is just nothing to follow in it. */
function blank(h: string, p: string) {
  title("My log");
  const file = log?.source === "file";
  html(view, `<section class="door blank"><div class="say"><h1 class="huge">${h}</h1><p>${p}</p></div><div class="ironbox">${barbell(kit(unit).bar, unit)}</div>
    <div class="acts"><button class="btn" id="more" type="button">${file ? "Open a newer file" : "Read Hevy again"}</button><a class="btn line" href="/app?log=sample">Look at Walt's log</a></div></section>`);
  $("more").addEventListener("click", () => { if (file) pickFile(); else void read(false, true); });
}
function home() {
  const pick = pickStory();
  if (!all.length) return blank("No workouts yet", "Your Hevy log is empty. Finish a workout in Hevy, then read it again here.");
  if (!pick) return blank("Nothing to follow yet", `${many(all.length, "workout")} read, with bodyweight, cardio or timed sets only. Old Max follows weights you can count, so lift something with a number on it.`);
  title("Last workout");
  html(view, `<div class="apphero heated"></div><section class="section" id="workout"><div class="wrap"><div class="dayhead"><h2></h2><div class="walk"><button class="btn line" data-go="-1" type="button">Earlier</button><button class="btn line" data-go="1" type="button">Later</button><canvas aria-hidden="true"></canvas></div></div><div class="workout"></div></div></section>`);
  hero(find(".apphero"), pick.lift, pick.w, pick.others, `<a class="btn go" href="#/today">Warm up for today</a>`);
  const line = strip(find<HTMLCanvasElement>(".walk canvas"), all, (i) => day(i));
  stops.push(line.end);
  let inner: (() => void)[] = [], then = false;
  stops.push(() => inner.forEach((s) => s()));
  const [prev, next] = view.querySelectorAll<HTMLButtonElement>("[data-go]");
  prev!.addEventListener("click", () => day(open - 1)); next!.addEventListener("click", () => day(open + 1));
  function day(i: number) {
    open = Math.max(0, Math.min(all.length - 1, i));
    inner.forEach((s) => s()); inner = [];
    const d = all[open]!, box = find(".workout");
    html(find(".dayhead h2"), `${dateLong(d.t)} <span>${esc(d.title || "Workout")}</span>`);
    prev!.disabled = open === 0; next!.disabled = open === all.length - 1;
    line.show(open);
    const left = d.entries.filter((t) => !d.lifts.some((l) => l.lift.title === t));
    html(box, `<div class="news"><div class="day" aria-live="polite"></div>${left.length ? `<p class="aside">No weight to follow: ${left.map(esc).join(", ")}.</p>` : ""}</div><div>${d.lifts.length ? `<div class="setshead"><span class="small">Each set next to the day it was your max</span><div class="sw"></div></div>` : ""}<div class="many">${d.lifts.map(({ lift }) => `<div class="one"><div class="liftrow"><a href="${link(lift)}">${esc(plain(lift.title))}</a><span class="small">${unit}</span></div><div class="steps"></div></div>`).join("")}</div></div>`);
    dayCard(find(".day", box), d, unit, 6, false);
    const rungs = d.lifts.map(({ lift, i: k }, n) => ladder(box.querySelectorAll<HTMLElement>(".steps")[n]!, { lift, i: k, unit }));
    inner.push(...rungs.map((r) => r.end));
    const sw = box.querySelector<HTMLElement>(".sw");
    if (sw) {
      const set = thenNow(sw, "That day", (t) => { then = t; rungs.forEach((r) => r.show(t)); });
      if (!rungs.some((r) => r.old)) sw.hidden = true; else if (then) set(true);
    }
  }
  day(open);
}

const oldCount = (l: Lift) => l.reigns.filter((r) => isOld(r, l.sessions.length - 1)).length;
function every() {
  title("Every lift");
  const old = lifts.reduce((n, l) => n + oldCount(l), 0);
  html(view, `<section class="page"><div class="wrap"><h1>${many(lifts.length, "lift")}. <span>${many(old, "old max", "old maxes")}.</span></h1><p class="lead2">Every weight that was once the most you could do, colored by how close it is to your best today. Orange is still close to it, gray is far below.</p>
    <ul class="lifts">${lifts.map((l) => {
      const best = l.sessions.at(-1)!.best, maxes = l.reigns.filter((r) => !r.start || l.reigns.length === 1), top = l.reigns.at(-1)!, shown = maxes.slice(-8);
      return `<li><a href="${link(l)}"><span class="t">${esc(plain(l.title))}</span><span class="chain">${maxes.length > shown.length ? `<span class="n">${maxes.length - shown.length} more, then</span>` : ""}${shown.map((r) => { const c = chip(r.w / best); return `<i style="--c:${css(c.bg)};--t:${css(c.ink)}">${num(r.w)}</i>`; }).join("")}</span><span class="n"><b>${num(top.w)} ${unit}</b><br>since ${dateLong(l.sessions[top.from]!.t)}</span></a></li>`;
    }).join("")}</ul></div></section>`);
}

function one(lift: Lift) {
  title(plain(lift.title));
  const ss = lift.sessions, end = ss.length - 1, best = ss[end]!.best, maxes = lift.reigns.filter((r) => !r.start).reverse(), n = oldCount(lift);
  html(view, `<section class="page"><div class="wrap"><h1>${esc(plain(lift.title))} <span>${n ? `${many(n, "old max", "old maxes")} in ${many(ss.length, "workout")}` : many(ss.length, "workout")}</span></h1>
    <div class="chart"></div><p class="small spot" aria-live="polite"></p><div class="bio"><p class="big"></p><dl></dl></div><div class="acts"><a class="btn go" href="${toRack(lift, lately(lift))}">Warm up for it</a><a class="btn line watch"></a><button class="btn line" id="play" type="button">Play the whole log</button></div>
    ${maxes.length ? `<table class="table"><caption class="sr">Every max of this lift</caption><thead><tr><th>Weight, ${unit}</th><th>Your max on</th><th>Held for</th><th>First warm-up</th><th>Most reps</th><th>Of your best today</th></tr></thead><tbody>${maxes.map((r) => {
      const b = biography(lift, r.w)!, t = ss[r.from]!.t;
      return `<tr><td><a href="${link(lift, r.w)}" aria-label="Watch ${num(r.w)} day by day">${num(r.w)}</a></td><td data-l="Your max on">${dateLong(t)}</td><td data-l="Held for">${r.until === null ? "still is" : span(Math.max(1, daysBetween(t, ss[r.until]!.t)))}</td><td data-l="First warm-up">${b.cooled ? dateLong(b.cooled) : b.backed && !b.passed ? "only after the top set" : "not yet"}</td><td data-l="Most reps">${b.most.reps}, on ${dateLong(b.most.t)}</td><td data-l="Of your best today"><span class="bar" style="width:${Math.round(Math.min(1, b.heatNow) * 74)}px;background:${css(mark(b.heatNow))}"></span>${Math.round(b.heatNow * 100)}%</td></tr>`;
    }).join("")}</tbody></table>` : `<p class="lead2" style="margin-top:32px">No new max yet since the first two days. Those are you finding a starting weight, so they don't count.</p>`}
    <p class="aside">Your best is an estimate of one rep from the last twelve weeks of sets: ${num(Math.round(best))} ${unit} today.</p></div></section>`);
  const show = (w: number) => {
    find(".bio .big").textContent = num(w);
    html(find(".bio dl"), facts(lift, biography(lift, w)!).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(""));
    const a = find<HTMLAnchorElement>(".watch"), r = lift.reigns.find((x) => x.w === w);
    a.href = link(lift, w); a.textContent = r && isOld(r, end) ? `Watch ${num(w)} get lighter` : `See ${num(w)} day by day`;
  };
  const sel = stories([lift])[0]?.reign.w ?? (lift.reigns.filter((r) => isOld(r, end)).at(-1) ?? lift.reigns.at(-1)!).w;
  const f = field(find(".chart"), { lift, unit, sel, pick: show, point: (s) => { find(".spot").textContent = s ? pointed(s) : ""; } });
  stops.push(f.end); show(f.sel);
  $("play").addEventListener("click", () => f.play());
}

const toRack = (lift: Lift, w: number, done = 0) => `#/today/${encodeURIComponent(lift.ex)}/${w}${done ? `/${done}` : ""}`;
/** Where today's warm-ups stopped, so that a look at another page or a reload does not start them over. Gone with the tab. */
type Kept = [string, { w: number; done: number }][];
interface Stop { ex: string; at: number; all: Partial<Record<Unit, Kept>> }
const STOP = "old-max-today", HOURS = 3 * 3_600_000;
function stopped(): Stop | null {
  try { const s = JSON.parse(sessionStorage.getItem(STOP) ?? "null") as Stop | null; return s?.all && Date.now() - s.at < HOURS ? s : null; } catch { return null; }
}
/** The page for the gym: what to put on the bar next. Its state lives in the address, so a locked phone comes back to the same step. */
function today(lift: Lift | undefined, w: number, done: number) {
  title("Today");
  const stop = stopped(), kept = new Map(stop?.all[unit]), again = lift ?? lifts.find((l) => l.ex === stop?.ex);
  if (again && !(lift && w > 0)) {
    // No weight in the address: go on where it stopped, or from the same weight in the other unit.
    const other: Unit = unit === "lb" ? "kg" : "lb", there = new Map(stop?.all[other]).get(again.ex), at = kept.get(again.ex) ?? (there && { w: across(there.w, other, unit, again.gear), done: 0 });
    if (at) { lift = again; w = at.w; done = at.done; history.replaceState(null, "", toRack(lift, w, done)); }
  }
  // Lifts trained lately come first. The weight starts from the heaviest set of the last time.
  const list = [...lifts].sort((a, b) => b.sessions.at(-1)!.t - a.sessions.at(-1)!.t || b.sessions.length - a.sessions.length), first = lift ?? list[0]!;
  html(view, `<section class="page"><div class="wrap"><h1 class="sr">Today</h1><div class="rackbox"></div><p class="aside">Old Max can only read, so log the set in Hevy as usual. Wrong bar or plates? <a class="text" href="#/gym">Change them in My gym</a>.</p></div></section>`);
  stops.push(rack(find(".rackbox"), { lifts: list, lift: first, w: w > 0 && w <= 2000 ? w : lately(first), unit, done, kept, changed: (l, x, d) => { try { sessionStorage.setItem(STOP, JSON.stringify({ ex: l.ex, at: Date.now(), all: { ...stopped()?.all, [unit]: [...kept] } } satisfies Stop)); } catch { /* it stays in the address */ } history.replaceState(null, "", toRack(l, x, d)); } }).end);
  // The screen stays on while the page is open. Not every phone allows it.
  let lock: { release: () => Promise<void> } | null = null, gone = false;
  const wake = () => { if (document.visibilityState === "visible" && !gone) void navigator.wakeLock?.request("screen").then((l) => { if (gone) void l.release(); else lock = l; }, () => {}); };
  wake(); document.addEventListener("visibilitychange", wake);
  stops.push(() => { gone = true; document.removeEventListener("visibilitychange", wake); void lock?.release(); });
}
function gymPage() {
  title("My gym");
  const k = kit(unit), warm = Math.round(warmLine() * 100);
  html(view, `<section class="page"><div class="wrap"><h1>My gym</h1><p class="lead2">Every bar in the log is drawn with these, and every warm-up is counted with them.</p>
    <div class="gymbar"><div class="ironbox"></div><p class="small"></p></div>
    <div class="gymset"><div><h2>The bar</h2><div class="pick" data-set="bar">${BARS[unit].map((b) => `<button type="button" class="chip" data-v="${b}" aria-pressed="${b === k.bar}">${num(b)}</button>`).join("")}</div></div>
    <div><h2>Plates you can use</h2><div class="pick" data-set="plate">${PLATES[unit].map((p) => `<button type="button" class="chip" data-v="${p}" aria-pressed="${k.plates.includes(p)}">${num(p)}</button>`).join("")}</div></div>
    <div><h2>A warm-up is under <output>${warm}%</output> of your best</h2><p class="lead2">Move it and the dates of every first warm-up move too.</p><input type="range" class="range" min="60" max="90" step="5" value="${warm}" aria-label="A warm-up is under this share of your best, in percent"></div></div><div class="acts"><button class="btn line" id="reset" type="button">Back to a standard gym</button></div></div></section>`);
  const draw = () => {
    const now = kit(unit), w = now.bar + 2 * now.plates.reduce((a, p) => a + p, 0);
    html(find(".gymbar .ironbox"), iron(w, { gear: "barbell", unit, big: true, side: now.plates, ratio: innerWidth < 640 ? 2.85 : 5.4 }));
    find(".gymbar p").textContent = `One of each on a ${num(now.bar)} ${unit} bar: ${num(w)} ${unit}.`;
    chrome();
  };
  view.querySelectorAll<HTMLElement>("[data-set]").forEach((g) => g.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-v]");
    if (!b) return;
    const v = Number(b.dataset.v), now = kit(unit);
    if (g.dataset.set === "bar") { keepGym({ ...gym, [unit]: { bar: v, plates: now.plates } }); g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
    else {
      const plates = now.plates.includes(v) ? now.plates.filter((p) => p !== v) : [...now.plates, v];
      if (!plates.length) return;
      keepGym({ ...gym, [unit]: { bar: now.bar, plates } }); b.setAttribute("aria-pressed", String(plates.includes(v)));
    }
    draw();
  }));
  const range = find<HTMLInputElement>(".range");
  range.addEventListener("input", () => { find("output").textContent = `${range.value}%`; });
  range.addEventListener("change", () => { keepGym({ ...gym, warm: Number(range.value) / 100 }); if (log) all = days(log.workouts, lifts); });
  $("reset").addEventListener("click", () => { keepGym({}); if (log) all = days(log.workouts, lifts); gymPage(); });
  draw();
}

function route() {
  if (!log) return;
  const [, page, ex, w, step] = location.hash.split("/"), lift = ex ? lifts.find((l) => encodeURIComponent(l.ex) === ex || l.ex === ex) : undefined;
  clear();
  view.ondragover = view.ondrop = view.ondragleave = null;
  bar.querySelectorAll<HTMLAnchorElement>("nav a").forEach((a) => { const on = a.getAttribute("href") === (page === "lifts" || page === "lift" || page === "max" ? "#/lifts" : page === "today" ? "#/today" : page === "gym" ? "" : "#/"); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  if (page === "gym") return gymPage();
  if (page === "today" && lifts.length) return today(lift, Number(w), Math.max(0, Math.floor(Number(step)) || 0));
  if (page === "lifts" && lifts.length) return every();
  if (page === "lift" && lift) return one(lift);
  if (page === "max" && lift && lift.sessions.some((s) => s.sets.some((x) => x.w === Number(w)))) {
    title(`${num(Number(w))}, ${plain(lift.title)}`);
    html(view, `<div class="apphero heated"></div>`);
    return hero(find(".apphero"), lift, Number(w), maxesOf(lift), `<a class="btn" href="${link(lift)}">All of ${esc(plain(lift.title))}</a>`);
  }
  home();
}
addEventListener("hashchange", () => { route(); scrollTo(0, 0); view.focus({ preventScroll: true }); });
onLeft(() => { if (log?.source === "hevy") { log = null; tell(""); door("You disconnected Old Max in another tab. The log is deleted from this browser."); } });

/* ---------- start ---------- */
const SAID: Record<string, string> = {
  denied: "You said no on Hevy, so nothing was read.",
  expired: "That sign-in took too long or was already used. Try once more.",
  down: "Hevy did not answer. Try again in a minute, or open an export file.",
  refused: "Hevy did not let Old Max in. That is on our side, not yours. An export file does the same job.",
  closed: "Signing in with Hevy is not open on this copy of the site yet. An export file does the same job.",
};
async function start() {
  const q = new URLSearchParams(location.search), said = q.get("hevy");
  if (q.get("log") === "sample") {
    use({ source: "sample", owner: "", name: DEMO_NAME, unit: "lb", workouts: demoLog(), templates: {}, synced: 0 });
    chrome(); return route();
  }
  if (said) history.replaceState(null, "", "/app");
  if (said === "connected") note("new");
  const mine = await load();
  // Until we know who signed in, the log kept here may belong to somebody else, so it stays out of sight.
  // Signed in and nothing here: the first reading was cut short, so it goes on by itself.
  if (said === "connected" || (mine ? mine.source === "hevy" && signed() === "new" : !said && signed())) return read(true);
  if (!mine) return door(SAID[said ?? ""] ?? "");
  use(mine); chrome(); route();
  if (said && SAID[said]) tell(SAID[said]);
  else if (mine.source === "hevy" && Date.now() - mine.synced > FRESH_FOR) void read(false);
}
recallGym();
void start();
