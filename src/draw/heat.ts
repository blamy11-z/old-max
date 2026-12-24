type RGB = readonly [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as RGB;
export const mix = (a: RGB, b: RGB, k: number): RGB => a.map((v, i) => Math.round(v + (b[i]! - v) * k)) as unknown as RGB;
export const css = (c: RGB) => `rgb(${c.join(" ")})`;
const ramp = (stops: [number, string][]) => {
  const s = stops.map(([k, c]) => [k, hex(c)] as const);
  return (h: number): RGB => {
    if (h <= s[0]![0]) return s[0]![1];
    for (let i = 1; i < s.length; i++) if (h <= s[i]![0]) return mix(s[i - 1]![1], s[i]![1], (h - s[i - 1]![0]) / (s[i]![0] - s[i - 1]![0]));
    return s.at(-1)![1];
  };
};

/** The page around one weight. 1 is "the most you could lift that day", past 1 it is out of reach. */
export const ground = ramp([[0.62, "#1f1819"], [0.76, "#2a1f1f"], [0.84, "#6a2718"], [0.92, "#bd3f17"], [1, "#f05a22"], [1.35, "#f7a13d"], [2, "#f9d27e"]]);
/** The same heat for small marks on dark iron: cold ones have to stay visible. */
export const mark = ramp([[0.4, "#6f625c"], [0.6, "#85756d"], [0.74, "#94705f"], [0.85, "#c0623a"], [0.94, "#ea5a24"], [1, "#ff6a2e"]]);

const lum = (c: RGB) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
export const INK: RGB = hex("#1c0e08"), CHALK: RGB = hex("#f6ece4");
const IRON: RGB = hex("#e9ded4");

/** A chip behind a number. Cold ones are darkened so that light text reads on all of them. */
export const chip = (h: number): { bg: RGB; ink: RGB } => (h < 0.85 ? { bg: mix(mark(h), hex("#2a1f1f"), 0.36), ink: CHALK } : { bg: mark(h), ink: INK });

/** Whichever of the two inks reads better on this color. */
const readable = (c: RGB): RGB => ((lum(c) + 0.05) / (lum(INK) + 0.05) >= (lum(CHALK) + 0.05) / (lum(c) + 0.05) ? INK : CHALK);

/** Page, text and iron for one moment. Whichever text color reads better on that page wins. */
export function weather(h: number): { bg: RGB; ink: RGB; plate: RGB } {
  const bg = ground(h), ink = readable(bg);
  return { bg, ink, plate: ink === INK ? INK : mix(bg, IRON, 0.84) };
}
export function paint(el: HTMLElement, h: number) {
  const w = weather(h);
  el.style.setProperty("--bg", css(w.bg));
  el.style.setProperty("--ink", css(w.ink));
  el.style.setProperty("--plate", css(w.plate));
}
