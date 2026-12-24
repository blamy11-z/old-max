type RGB = readonly [number, number, number];
type Lab = readonly [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as RGB;
export const css = (c: RGB) => `rgb(${c.join(" ")})`;

/* Colors are mixed the way the eye sees them (OKLab). Halfway from orange to gray stays warm instead of going muddy. */
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
function lab(c: RGB): Lab {
  const [r, g, b] = c.map(lin) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function rgb([L, a, b]: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
export const mix = (a: RGB, b: RGB, k: number): RGB => { const p = lab(a), q = lab(b); return rgb([0, 1, 2].map((i) => p[i]! + (q[i]! - p[i]!) * k) as unknown as Lab); };
const ramp = (stops: [number, string][]) => {
  const s = stops.map(([k, c]) => [k, hex(c)] as const);
  return (h: number): RGB => {
    if (h <= s[0]![0]) return s[0]![1];
    for (let i = 1; i < s.length; i++) if (h <= s[i]![0]) return mix(s[i - 1]![1], s[i]![1], (h - s[i - 1]![0]) / (s[i]![0] - s[i - 1]![0]));
    return s.at(-1)![1];
  };
};

/** The room around the bar. The iron carries the heat, the room only warms up a little, so the text never has to change color. */
export const ground = ramp([[0.7, "#2a1f1f"], [0.82, "#3a231d"], [0.92, "#5c2a1a"], [1, "#7d3219"], [1.5, "#8a3f1f"]]);
/** The bar itself, from cold steel to just out of the fire. */
export const metal = ramp([[0.7, "#cbc2ba"], [0.79, "#cdb3a3"], [0.86, "#d99570"], [0.93, "#ea844d"], [1, "#fb8b47"], [1.4, "#ffc07a"]]);
/** The same heat for lines and chips on dark iron. */
export const mark = ramp([[0.45, "#6f625c"], [0.6, "#84736b"], [0.74, "#988178"], [0.83, "#b27556"], [0.92, "#dc703a"], [1, "#fb8b47"]]);

export const INK: RGB = hex("#1c0e08"), CHALK: RGB = hex("#f6ece4");
/** A chip behind a number. Cold ones are darkened so that light text reads on all of them. */
export const chip = (h: number): { bg: RGB; ink: RGB } => (h < 0.88 ? { bg: mix(mark(h), hex("#2a1f1f"), 0.45), ink: CHALK } : { bg: mark(h), ink: INK });

export const weather = (h: number): { bg: RGB; ink: RGB; plate: RGB } => ({ bg: ground(h), ink: CHALK, plate: metal(h) });
export function paint(el: HTMLElement, h: number) {
  const w = weather(h);
  el.style.setProperty("--bg", css(w.bg));
  el.style.setProperty("--plate", css(w.plate));
}
