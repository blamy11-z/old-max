import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCESS, cookies, keep, open, REFRESH, seal, STATE, type Env } from "../functions/_lib/session.ts";
import { onRequestGet as callback } from "../functions/api/callback.ts";
import { onRequestGet as connect } from "../functions/api/connect.ts";
import { onRequestPost as disconnect } from "../functions/api/disconnect.ts";
import { onRequestPost as token } from "../functions/api/token.ts";

const env: Env = { HEVY_CLIENT_ID: "client", HEVY_CLIENT_SECRET: "client-secret", SESSION_KEY: "only-for-tests" };
type Handler = typeof connect;
const call = (h: Handler, url: string, init: RequestInit & { jar?: string } = {}, e: Env = env) => {
  const request = new Request(`https://old-max.test${url}`, init);
  const headers = new Headers(request.headers);
  if (init.jar) headers.set("cookie", init.jar);
  return h({ request: { url: request.url, method: request.method, headers }, env: e } as never) as Promise<Response>;
};
const mine = { method: "POST", headers: { "sec-fetch-site": "same-origin" } };
const jarOf = (set: string[]) => set.map((c) => c.split(";")[0]).join("; ");
const hevy = (status: number, body: unknown = {}) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(body, { status }));
const FRESH = { access_token: "a2", refresh_token: "r2", expires_in: 3600 };
afterEach(() => vi.restoreAllMocks());

describe("sealed cookies", () => {
  it("open with the right key and name only", async () => {
    const s = await seal("secret", REFRESH, "k");
    expect(s).not.toContain("secret");
    expect(await open(s, REFRESH, "k")).toBe("secret");
    expect(await open(s, ACCESS, "k")).toBeNull();
    expect(await open(s, REFRESH, "other")).toBeNull();
    expect(await open("junk", REFRESH, "k")).toBeNull();
    expect(await open(undefined, REFRESH, "k")).toBeNull();
  });
});

describe("signing in", () => {
  it("sends the visitor to Hevy with a state only their browser knows", async () => {
    const r = await call(connect, "/api/connect"), to = new URL(r.headers.get("location")!);
    expect(to.origin + to.pathname).toBe("https://hevy.com/oauth/authorize");
    expect(to.searchParams.get("redirect_uri")).toBe("https://old-max.test/api/callback");
    expect(r.headers.get("set-cookie")).toMatch(new RegExp(`^${STATE}=${to.searchParams.get("state")};.*HttpOnly; Secure; SameSite=Lax`));
    expect(to.href).not.toContain("client-secret");
  });
  it("says the door is closed while there is no client id", async () => {
    expect((await call(connect, "/api/connect", {}, {})).headers.get("location")).toBe("/app?hevy=closed");
  });
  it("trades the code and keeps nothing readable in the browser", async () => {
    const f = hevy(200, FRESH);
    const r = await call(callback, "/api/callback?code=c&state=s", { jar: `${STATE}=s` });
    expect(r.headers.get("location")).toBe("/app?hevy=connected");
    const set = r.headers.getSetCookie();
    expect(set).toHaveLength(3);
    expect(set.join()).not.toMatch(/\ba2\b|\br2\b/);
    expect(String(f.mock.calls[0]![1]!.body)).toContain("grant_type=authorization_code");
  });
  it("sends the secret clean, even if a byte order mark was pasted along with it", async () => {
    const f = hevy(200, FRESH);
    await call(callback, "/api/callback?code=c&state=s", { jar: `${STATE}=s` }, { ...env, HEVY_CLIENT_SECRET: "\uFEFFclient-secret\r\n" });
    expect(new URLSearchParams(String(f.mock.calls[0]![1]!.body)).get("client_secret")).toBe("client-secret");
  });
  it("doesn't blame the visitor when Hevy turns the site's own key away", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    hevy(401, { error: "invalid_client", error_description: "Invalid client credentials" });
    const r = await call(callback, "/api/callback?code=c&state=s", { jar: `${STATE}=s` });
    expect(r.headers.get("location")).toBe("/app?hevy=refused");
    expect(said.mock.calls.join()).toContain("invalid_client");
    expect(said.mock.calls.join()).not.toContain("client-secret");
  });
  it("keeps the sign-in when only the site's key is refused", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    hevy(401, { error: "invalid_client" });
    const jar = `${REFRESH}=${await seal("r1", REFRESH, env.SESSION_KEY!)}`;
    const r = await call(token, "/api/token", { ...mine, jar });
    expect(r.status).toBe(502);
    expect(r.headers.getSetCookie()).toHaveLength(0);
  });
  it("refuses a state from somewhere else, a cancelled sign-in and an old code", async () => {
    const f = hevy(400);
    expect((await call(callback, "/api/callback?code=c&state=x", { jar: `${STATE}=s` })).headers.get("location")).toBe("/app?hevy=expired");
    expect((await call(callback, "/api/callback?error=access_denied&state=s", { jar: `${STATE}=s` })).headers.get("location")).toBe("/app?hevy=denied");
    expect(f).not.toHaveBeenCalled();
    expect((await call(callback, "/api/callback?code=c&state=s", { jar: `${STATE}=s` })).headers.get("location")).toBe("/app?hevy=expired");
  });
});

describe("the token", () => {
  const jar = async (left: number) => jarOf(await keep({ access: "a1", refresh: "r1", until: Date.now() + left }, env.SESSION_KEY!));
  it("is reused while it is good", async () => {
    const f = hevy(200, FRESH);
    expect(await (await call(token, "/api/token", { ...mine, jar: await jar(3_600_000) })).json()).toMatchObject({ token: "a1" });
    expect(f).not.toHaveBeenCalled();
  });
  it("is refreshed near its end, and the new refresh token replaces the spent one", async () => {
    const f = hevy(200, FRESH);
    const r = await call(token, "/api/token", { ...mine, jar: await jar(60_000) });
    expect(await r.json()).toMatchObject({ token: "a2" });
    expect(String(f.mock.calls[0]![1]!.body)).toContain("refresh_token=r1");
    const next = cookies(new Request("https://x.test", { headers: {} }));
    expect(next).toEqual({});
    const sealed = r.headers.getSetCookie().find((c) => c.startsWith(REFRESH))!.split(";")[0]!.slice(REFRESH.length + 1);
    expect(await open(sealed, REFRESH, env.SESSION_KEY!)).toBe("r2");
  });
  it("signs out when Hevy says the refresh token is spent, and not when Hevy is down", async () => {
    hevy(400);
    const lost = await call(token, "/api/token", { ...mine, jar: await jar(0) });
    expect([lost.status, lost.headers.getSetCookie().length]).toEqual([401, 2]);
    vi.restoreAllMocks(); hevy(503);
    const down = await call(token, "/api/token", { ...mine, jar: await jar(0) });
    expect([down.status, down.headers.getSetCookie().length]).toEqual([502, 0]);
  });
  it("is never handed to another site", async () => {
    for (const site of ["cross-site", "same-site", "none"]) expect((await call(token, "/api/token", { method: "POST", headers: { "sec-fetch-site": site }, jar: await jar(3_600_000) })).status).toBe(403);
    expect((await call(token, "/api/token", { method: "POST", headers: { origin: "https://evil.test" }, jar: await jar(3_600_000) })).status).toBe(403);
    expect((await call(disconnect, "/api/disconnect", { method: "POST", headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
  });
  it("is gone after disconnect", async () => {
    const r = await call(disconnect, "/api/disconnect", mine);
    expect(r.headers.getSetCookie().every((c) => c.includes("Max-Age=0"))).toBe(true);
  });
});
