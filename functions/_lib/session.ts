/**
 * The only thing this server keeps for anyone is a pair of cookies in their own browser, sealed with AES-GCM.
 * There is no database, and workouts never pass through here: the page reads them from Hevy directly.
 */
export interface Env {
  HEVY_CLIENT_ID?: string;
  HEVY_CLIENT_SECRET?: string;
  SESSION_KEY?: string;
  /** Only tests change this. */
  HEVY_SITE?: string;
}

export interface Tokens {
  access: string;
  refresh: string;
  /** Milliseconds. */
  until: number;
}

export const STATE = "__Host-om_state";
export const ACCESS = "__Host-om_a";
export const REFRESH = "__Host-om_r";
const YEAR = 31_536_000;

export type Ready = Env & { HEVY_CLIENT_ID: string; HEVY_CLIENT_SECRET: string; SESSION_KEY: string };
export const configured = (env: Env): env is Ready => !!(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET && env.SESSION_KEY);
export const hevy = (env: Env) => env.HEVY_SITE || "https://hevy.com";

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const utf = new TextEncoder();

async function key(secret: string) {
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", utf.encode(secret)), "AES-GCM", false, ["encrypt", "decrypt"]);
}
/** The cookie name is part of the seal, so one cookie can't be passed off as another. */
export async function seal(value: string, name: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf.encode(name) }, await key(secret), utf.encode(value));
  return `${b64(iv)}.${b64(new Uint8Array(body))}`;
}
export async function open(sealed: string | undefined, name: string, secret: string): Promise<string | null> {
  if (!sealed) return null;
  try {
    const [iv, body] = sealed.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv!), additionalData: utf.encode(name) }, await key(secret), unb64(body!));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export function cookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
export const cookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const drop = (name: string) => cookie(name, "", 0);

export async function keep(t: Tokens, secret: string): Promise<string[]> {
  return [
    cookie(ACCESS, await seal(JSON.stringify([t.access, t.until]), ACCESS, secret), Math.max(60, Math.floor((t.until - Date.now()) / 1000))),
    cookie(REFRESH, await seal(t.refresh, REFRESH, secret), YEAR),
  ];
}

export function reply(body: unknown, status = 200, set: string[] = []): Response {
  const h = new Headers({ "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  for (const c of set) h.append("set-cookie", c);
  return new Response(JSON.stringify(body), { status, headers: h });
}
export function go(location: string, set: string[] = []): Response {
  const h = new Headers({ location, "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of set) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
}
/** A page on another site can't ask for the token or sign anyone out. */
export function ours(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  return request.headers.get("origin") === new URL(request.url).origin;
}

/** The code or the refresh token is spent, and only a new sign-in helps. */
export class Lost extends Error {}
/** Hevy doesn't know this site's own id or secret. A new sign-in won't help, only its owner can. */
export class Refused extends Error {}
/** Hevy answers 400 or 401 to a spent token. Anything else is trouble on the way, and the sign-in stays. */
export async function trade(env: Ready, form: Record<string, string>): Promise<Tokens> {
  // Windows can slip a byte order mark in front of a piped secret. trim() takes that off too.
  const client_id = env.HEVY_CLIENT_ID.trim(), client_secret = env.HEVY_CLIENT_SECRET.trim();
  const r = await fetch(`${hevy(env)}/api/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ ...form, client_id, client_secret }).toString(),
    signal: AbortSignal.timeout(12_000),
  });
  if (r.status === 400 || r.status === 401) {
    const { error } = (await r.json().catch(() => ({}))) as { error?: unknown };
    if (error !== "invalid_client") throw new Lost(`Hevy said ${r.status}`);
    console.error("Hevy refused the site's own credentials: invalid_client");
    throw new Refused("invalid_client");
  }
  if (!r.ok) throw new Error(`Hevy said ${r.status}`);
  const d = (await r.json()) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof d.access_token !== "string" || typeof d.refresh_token !== "string") throw new Error("Hevy sent no token");
  const life = typeof d.expires_in === "number" && d.expires_in > 0 ? d.expires_in : 3600;
  return { access: d.access_token, refresh: d.refresh_token, until: Date.now() + life * 1000 };
}
