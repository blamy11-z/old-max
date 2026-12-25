import type { Lift } from "../core/lives.ts";
import type { Unit } from "../core/types.ts";
import { dateLong, num } from "../core/units.ts";
import { plain, standing } from "../words.ts";
import { css, weather } from "./heat.ts";
import { iron } from "./iron.ts";

const W = 1080, H = 1350;
const MINE: Record<string, string> = { "your max": "my max", "your heaviest": "my heaviest", "your warm-up": "my warm-up" };

/** A drawing turned into an image can't see the fonts of the page, so the font travels inside it. */
let inside: Promise<string> | null = null;
const clash = () => (inside ??= fetch("/fonts/clash-500.woff2").then((r) => r.arrayBuffer()).then((b) => {
  let s = "";
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return `<style>@font-face{font-family:Clash;src:url(data:font/woff2;base64,${btoa(s)})}text{font-family:Clash}</style>`;
}).catch(() => ""));

async function half(g: CanvasRenderingContext2D, y: number, h: number, lift: Lift, w: number, unit: Unit, i: number, line: string) {
  const now = standing(lift, w, i), c = weather(now.hot ? now.heat : Math.min(0.96, now.heat)), bg = css(c.bg), ink = css(c.ink), tall = h > 1000;
  g.fillStyle = bg; g.fillRect(0, y, W, h);
  g.fillStyle = ink; g.textAlign = "center";
  g.font = "500 34px Switzer"; g.fillText(dateLong(lift.sessions[i]!.t), W / 2, y + (tall ? 210 : 92));
  let size = tall ? 190 : 150;
  const two = tall && line.length > 13, parts = two ? [`${num(w)} ${line.split(" ")[1]}`, line.split(" ").slice(2).join(" ")] : [line];
  g.letterSpacing = "-0.035em";
  for (; size > 60; size -= 2) { g.font = `500 ${size}px Clash`; if (Math.max(...parts.map((p) => g.measureText(p).width)) <= W - 130) break; }
  const top = y + (tall ? 260 : 124) + size * 0.8;
  parts.forEach((p, k) => g.fillText(p, W / 2, top + k * size * 0.98));
  g.letterSpacing = "0px";
  const svg = iron(w, { gear: lift.gear, unit, top: Math.max(...lift.sessions.map((s) => s.top)), big: true, ratio: tall ? 2.85 : 3.7 })
    .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="640" ').replace("<defs>", `${await clash()}<defs>`).replaceAll("var(--plate)", css(c.plate)).replaceAll("var(--bg)", bg);
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await img.decode();
  const box = /viewBox="0 [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg)!, ratio = +box[1]! / +box[2]!, iw = Math.min(W - 110, 640 * ratio), ih = iw / ratio;
  const free0 = top + (parts.length - 1) * size + 40, free1 = y + h - (tall ? 150 : 70), room = Math.min(ih, free1 - free0), k = room / ih;
  // Browsers fit the drawing inside the image box, so draw the box that holds it.
  const dh = Math.max(room, 1), dw = iw * k, full = 1600 / 640;
  const bw = ratio > full ? dw : dh * full, bh = ratio > full ? dw / full : dh;
  g.drawImage(img, W / 2 - bw / 2, (free0 + free1) / 2 - bh / 2, bw, bh);
  return ink;
}

/** A tall picture for a phone: the day the weight was the max above, the last time below. Made on this device. */
export async function picture(lift: Lift, w: number, unit: Unit): Promise<Blob> {
  const fonts = ["500 100px Clash", "500 34px Switzer", "400 30px Switzer"];
  await Promise.all(fonts.map((f) => document.fonts.load(f)));
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = W; c.height = H;
  const reign = lift.reigns.find((r) => r.w === w);
  let last = lift.sessions.length - 1;
  while (last > 0 && !lift.sessions[last]!.sets.some((s) => s.w === w)) last--;
  const end = standing(lift, w, last), word = MINE[end.word] ?? end.word;
  let ink: string;
  if (!reign || reign.start || reign.from === last || end.word === "your max") ink = await half(g, 0, H, lift, w, unit, last, `${num(w)} is ${word}`);
  else {
    await half(g, 0, H / 2, lift, w, unit, reign.from, `${num(w)} was my max`);
    ink = await half(g, H / 2, H / 2, lift, w, unit, last, `${num(w)} is ${word}`);
  }
  g.fillStyle = ink; g.font = "500 28px Switzer"; g.textAlign = "left";
  g.fillText(`${plain(lift.title)}, ${unit}`, 56, H - 42);
  g.textAlign = "right"; g.font = "500 30px Clash"; g.fillText("Old Max", W - 56, H - 42);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}
