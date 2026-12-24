import type { Gear, Unit } from "../core/types.ts";
import { num, plates } from "../core/units.ts";

/** Plate sizes next to each other are real: a 45 is 450 mm across. Thickness and the grip are drawn to be read. */
const SIZE: Record<Unit, Record<number, [number, number]>> = {
  lb: { 45: [450, 66], 35: [356, 58], 25: [284, 50], 10: [228, 38], 5: [190, 32], 2.5: [160, 27], 1.25: [130, 24] },
  kg: { 25: [450, 70], 20: [450, 60], 15: [400, 54], 10: [325, 46], 5: [228, 38], 2.5: [190, 32], 1.25: [160, 27], 0.5: [134, 24], 0.25: [112, 20] },
};
const HALF = 235;
const SLEEVE = 330;

const plate = (x: number, h: number, t: number, name: string, big: boolean) => {
  const cx = x + t / 2, label = big && t > 40 && h > 200;
  const body = `x="${x}" y="${-h / 2}" width="${t}" height="${h}" rx="${Math.min(17, t / 3)}"`;
  return `<rect ${body}/>${big ? `<rect ${body} fill="url(#shade)"/>` : ""}`
    + (t < 24 ? "" : `<g fill="var(--bg)"><g opacity=".34"><rect x="${x + 8}" y="${-h / 2 + 18}" width="2.6" height="${h - 36}"/><rect x="${x + t - 10.6}" y="${-h / 2 + 18}" width="2.6" height="${h - 36}"/></g>`
      + (label ? `<text x="${cx}" y="${-h / 2 + 62}" text-anchor="middle" font-size="27" fill="#1c0e08">${name}</text><rect x="${cx - 3}" y="${-h / 2 + 88}" width="6" height="${h - 122}" rx="3" opacity=".5"/>` : `<rect x="${cx - 2.6}" y="${-h / 2 + 26}" width="5.2" height="${h - 52}" rx="2.6" opacity=".42"/>`) + "</g>");
};

function barbell(w: number, unit: Unit, wide: number, big: boolean, side = plates(w, unit).side): string {
  const load = { side }, inner = SLEEVE;
  const total = load.side.reduce((s, p) => s + SIZE[unit][p]![1] + 6, 0), k = Math.min(1, 250 / Math.max(1, total));
  let left = "", right = "", x = inner - 32;
  for (const p of load.side) {
    const [h, t0] = SIZE[unit][p]!, t = t0 * k;
    x -= t;
    left += plate(x, h, t, num(p), big); right += plate(wide - x - t, h, t, num(p), big);
    x -= 6 * k;
  }
  if (load.side.length) { left += `<rect x="${x - 38}" y="-40" width="38" height="80" rx="11"/>`; right += `<rect x="${wide - x}" y="-40" width="38" height="80" rx="11"/>`; }
  const g0 = inner - 6, g1 = wide - inner + 6, mid = wide / 2, ring = (a: number) => `<rect x="${a}" y="-24" width="5" height="48" fill="var(--bg)" opacity=".5"/>`;
  const knurl = (a: number, b: number) => `<rect x="${a}" y="-12.5" width="${b - a}" height="25" fill="url(#knurl)"/>`;
  return `<rect x="0" y="-24" width="${inner}" height="48" rx="9"/><rect x="${wide - inner}" y="-24" width="${inner}" height="48" rx="9"/>${ring(18)}${ring(wide - 23)}`
    + `<rect x="${g0}" y="-12.5" width="${g1 - g0}" height="25"/><rect x="${g0 - 20}" y="-46" width="26" height="92" rx="9"/><rect x="${g1 - 6}" y="-46" width="26" height="92" rx="9"/>`
    + `${knurl(g0 + 54, mid - 46)}${knurl(mid + 46, g1 - 54)}${big ? `<g fill="url(#shade)"><rect x="${g0}" y="-12.5" width="${g1 - g0}" height="25"/><rect y="-24" width="${inner}" height="48" rx="9"/><rect x="${wide - inner}" y="-24" width="${inner}" height="48" rx="9"/></g>` : ""}${left}${right}`;
}

function dumbbell(w: number, unit: Unit, wide: number, big: boolean): string {
  const lb = unit === "kg" ? w / 0.4536 : w, h = Math.min(330, 118 + Math.sqrt(Math.max(1, lb)) * 18), t = h * 0.56, grip = 210, c = wide / 2;
  const head = (x: number) => `<path d="M${x + t * 0.16} ${-h / 2}H${x + t * 0.84}L${x + t} ${-h / 2 + t * 0.2}V${h / 2 - t * 0.2}L${x + t * 0.84} ${h / 2}H${x + t * 0.16}L${x} ${h / 2 - t * 0.2}V${-h / 2 + t * 0.2}Z"/>`
    + `<rect x="${x + t * 0.14}" y="${-h / 2 + t * 0.26}" width="4" height="${h - t * 0.52}" fill="var(--bg)" opacity=".35"/>`
    + (big ? `<text x="${x + t / 2 + 4}" y="${h * 0.06}" text-anchor="middle" font-size="${Math.min(46, t * 0.36)}" fill="var(--bg)">${num(w)}</text>` : "");
  return `<rect x="${c - grip / 2 - 8}" y="-20" width="${grip + 16}" height="40" rx="8"/><rect x="${c - grip / 2 + 22}" y="-20" width="${grip - 44}" height="40" fill="url(#knurl)"/>${head(c - grip / 2 - t)}${head(c + grip / 2)}`;
}

/** A weight stack with the pin where the weight is, against the heaviest you ever pinned. */
function stack(w: number, top: number, wide: number): string {
  const n = 12, lit = Math.max(1, Math.round((w / Math.max(w, top)) * (n - 2))), W = 430, x = wide / 2 - W / 2, h = 31;
  let out = `<rect x="${wide / 2 - 9}" y="${-HALF + 4}" width="18" height="60" rx="6"/>`;
  for (let i = 0; i < n; i++) out += `<rect x="${x}" y="${-HALF + 52 + i * (h + 4)}" width="${W}" height="${h}" rx="6" opacity="${i < lit ? 1 : 0.24}"/>`;
  const py = -HALF + 52 + (lit - 1) * (h + 4) + h / 2;
  return out + `<rect x="${x + W - 60}" y="${py - 5}" width="130" height="10" rx="5"/><circle cx="${x + W + 78}" cy="${py}" r="19"/>`;
}
function kettlebell(w: number, unit: Unit, wide: number, big: boolean): string {
  const lb = unit === "kg" ? w / 0.4536 : w, r = Math.min(150, 74 + Math.sqrt(Math.max(1, lb)) * 7), c = wide / 2, y = 215 - r;
  return `<path d="M${c - r * 0.62} ${y - r * 0.6}C${c - r * 1.05} ${y - r * 1.95} ${c + r * 1.05} ${y - r * 1.95} ${c + r * 0.62} ${y - r * 0.6}" fill="none" stroke="var(--plate)" stroke-width="${r * 0.3}"/><circle cx="${c}" cy="${y}" r="${r}"/>`
    + (big ? `<text x="${c}" y="${y + r * 0.2}" text-anchor="middle" font-size="${r * 0.52}" fill="var(--bg)">${num(w)}</text>` : "");
}
function disc(w: number, wide: number): string {
  const c = wide / 2;
  return `<circle cx="${c}" cy="0" r="205"/><g fill="none" stroke="var(--bg)" opacity=".4"><circle cx="${c}" cy="0" r="186" stroke-width="4"/><circle cx="${c}" cy="0" r="84" stroke-width="4"/></g><circle cx="${c}" cy="0" r="26" fill="var(--bg)"/><text x="${c}" y="-116" text-anchor="middle" font-size="56" fill="var(--bg)">${num(w)}</text>`;
}

export interface Look {
  gear: Gear;
  unit: Unit;
  /** Heaviest of the lift, for the weight stack. */
  top?: number;
  /** Width over height of the space it has. The grip takes what is left, plates never stretch. */
  ratio?: number;
  big?: boolean;
  /** These plates and no others. */
  side?: number[];
}
let drawn = 0;
export function iron(w: number, look: Look): string {
  // Each drawing owns its grip pattern, or every bar on the page would take the color of the first one.
  const grip = `knurl${++drawn}`, shade = `shade${drawn}`;
  const wide = look.gear === "barbell" ? Math.round(Math.max(1340, Math.min(3300, HALF * 2 * (look.ratio ?? 3.75)))) : 1000;
  const big = !!look.big;
  const inside = look.gear === "barbell" ? barbell(w, look.unit, wide, big, look.side) : look.gear === "dumbbell" ? dumbbell(w, look.unit, wide, big)
    : look.gear === "stack" ? stack(w, look.top ?? w, wide) : look.gear === "kettlebell" ? kettlebell(w, look.unit, wide, big) : disc(w, wide);
  return `<svg class="iron" viewBox="0 ${-HALF} ${wide} ${HALF * 2}" aria-hidden="true"><defs><pattern id="${grip}" width="8" height="25" patternUnits="userSpaceOnUse" y="-12.5"><path d="M0 0L8 25M8 0L0 25" stroke="var(--bg)" stroke-width="2.6" opacity=".5"/></pattern>${big ? `<linearGradient id="${shade}" x2="0" y2="1"><stop offset=".35" stop-opacity="0"/><stop offset="1" stop-opacity=".32"/></linearGradient>` : ""}</defs><g fill="var(--plate)">${inside.replaceAll("#knurl", `#${grip}`).replaceAll("#shade", `#${shade}`)}</g></svg>`;
}

/** What a person would say is on the bar. */
export function loadWords(w: number, unit: Unit, gear: Gear): string {
  if (gear !== "barbell") return `${num(w)} ${unit}`;
  const l = plates(w, unit);
  if (!l.side.length) return w === l.bar ? "an empty bar" : `${num(w)} ${unit}`;
  const names = l.side.map(num), list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `${list} on each side`;
}
