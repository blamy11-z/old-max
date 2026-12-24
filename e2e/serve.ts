/**
 * The built site with the real functions and the real headers, next to a pretend hevy.com.
 * Node runs the TypeScript as it is. Nothing here ships.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { onRequestGet as callback } from "../functions/api/callback.ts";
import { onRequestGet as connect } from "../functions/api/connect.ts";
import { onRequestPost as disconnect } from "../functions/api/disconnect.ts";
import { onRequestPost as token } from "../functions/api/token.ts";

export const PORT = 4519;
const HEVY = 4520, dist = resolve(import.meta.dirname, "../dist");
const TYPE: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
const api: Record<string, unknown> = { "GET /api/connect": connect, "GET /api/callback": callback, "POST /api/token": token, "POST /api/disconnect": disconnect };
const all = readFileSync(join(dist, "_headers"), "utf8").split(/\n(?=\S)/)[0]!.split("\n").slice(1).map((l) => l.trim()).filter(Boolean).map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()] as [string, string]);

createServer((req, res) => {
  void (async () => {
    const url = new URL(req.url!, `http://localhost:${PORT}`), fn = api[`${req.method} ${url.pathname}`] as ((c: unknown) => Promise<Response>) | undefined;
    if (fn) {
      const closed = /om_closed=1/.test(req.headers.cookie ?? "");
      const env = closed ? {} : { HEVY_CLIENT_ID: "test-client", HEVY_CLIENT_SECRET: "test-secret", SESSION_KEY: "test-key", HEVY_SITE: `http://localhost:${HEVY}` };
      const r = await fn({ request: new Request(url, { method: req.method, headers: req.headers as Record<string, string> }), env });
      const h: Record<string, string | string[]> = Object.fromEntries(r.headers);
      h["set-cookie"] = r.headers.getSetCookie();
      res.writeHead(r.status, h).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const path = normalize(join(dist, decodeURIComponent(url.pathname)));
    const file = [path, `${path}.html`, join(path, "index.html")].find((f) => f.startsWith(dist) && existsSync(f) && statSync(f).isFile());
    for (const [k, v] of all) if (k !== "Strict-Transport-Security") res.setHeader(k, v);
    res.writeHead(file ? 200 : 404, { "content-type": TYPE[extname(file ?? "404.html")] ?? "application/octet-stream" });
    createReadStream(file ?? join(dist, "404.html")).pipe(res);
  })().catch((e: unknown) => { res.writeHead(500).end(String(e)); });
}).listen(PORT);

let spent = new Set<string>(), n = 0;
createServer((req, res) => {
  const url = new URL(req.url!, `http://localhost:${HEVY}`);
  if (url.pathname === "/oauth/authorize") {
    const back = new URL(url.searchParams.get("redirect_uri")!), say = /hevy_says=(\w+)/.exec(req.headers.cookie ?? "")?.[1];
    if (say === "no") back.searchParams.set("error", "access_denied"); else back.searchParams.set("code", `code-${++n}`);
    back.searchParams.set("state", say === "other" ? "someone-else" : url.searchParams.get("state")!);
    res.writeHead(302, { location: back.href }).end();
    return;
  }
  let body = "";
  req.on("data", (d: Buffer) => { body += d.toString(); });
  req.on("end", () => {
    const q = new URLSearchParams(body), key = q.get("code") ?? q.get("refresh_token") ?? "";
    // Like the real one: a code and a refresh token work once.
    const ok = q.get("client_id") === "test-client" && q.get("client_secret") === "test-secret" && key && !spent.has(key);
    spent.add(key);
    res.writeHead(ok ? 200 : 400, { "content-type": "application/json" }).end(JSON.stringify(ok ? { access_token: `access-${++n}`, refresh_token: `refresh-${n}`, expires_in: 3600, token_type: "Bearer" } : { error: "invalid_grant" }));
  });
}).listen(HEVY);
