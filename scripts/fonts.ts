/**
 * npm run fonts: takes the three font files straight from Fontshare.
 * The site may serve them, but their license doesn't allow copies in a repository, so they aren't in this one.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve(import.meta.dirname, "../public/fonts");
mkdirSync(dir, { recursive: true });
for (const [family, weight, file] of [["clash-display", 500, "clash-500"], ["switzer", 400, "switzer-400"], ["switzer", 500, "switzer-500"]] as const) {
  const css = await (await fetch(`https://api.fontshare.com/v2/css?f[]=${family}@${weight}`)).text();
  const at = css.match(/\/\/[^'"]+\.woff2/)?.[0];
  if (!at) throw new Error(`Fontshare has no ${family} ${weight}`);
  const r = await fetch(`https:${at}`);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  writeFileSync(resolve(dir, `${file}.woff2`), Buffer.from(await r.arrayBuffer()));
  console.log(`${file}.woff2`);
}
