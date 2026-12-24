import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

/** Numbers on the pages come from results/logs.json at build time: {{peopleWithCooledMax}}. Nobody types them. */
const results = JSON.parse(readFileSync(resolve(import.meta.dirname, "results/logs.json"), "utf8")) as Record<string, unknown>;
const numbers = {
  name: "numbers-from-results",
  transformIndexHtml: (html: string) => html.replace(/\{\{([\w.]+)\}\}/g, (_, path: string) => {
    const v = path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], results);
    if (v === undefined) throw new Error(`no ${path} in results/logs.json`);
    if (typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v)) return new Date(`${v}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return typeof v === "number" ? v.toLocaleString("en-US") : String(v);
  }),
};

export default defineConfig({
  plugins: [numbers],
  server: { port: 4517, strictPort: true },
  preview: { port: 4518, strictPort: true },
  build: { target: "es2022", modulePreload: { polyfill: false }, rollupOptions: { input: ["index.html", "app.html", "privacy.html", "terms.html", "404.html"].map((f) => resolve(import.meta.dirname, f)) } },
});
