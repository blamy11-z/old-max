import { HevyDown, type Net, SignedOut } from "./api.ts";

let held: { token: string; until: number } | null = null;

/** The sign-in cookies can't be seen from here, so the page notes when Hevy sent the person back. "new" lasts until we know whose log it is. */
type Signed = "new" | "known" | null;
const NOTE = "old-max-hevy";
let noted: Signed = null;
export function signed(): Signed {
  try { const v = localStorage.getItem(NOTE); return v === "new" || v === "known" ? v : null; } catch { return noted; }
}
export function note(v: Signed) {
  noted = v;
  try { if (v) localStorage.setItem(NOTE, v); else localStorage.removeItem(NOTE); } catch { /* it lasts for this tab */ }
}

/** Other tabs of this site hear that the person left and drop what they hold. */
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("old-max");
export function onLeft(then: () => void) {
  tabs?.addEventListener("message", (e) => { if (e.data === "left") { held = null; then(); } });
}

/**
 * Hevy refresh tokens work once. Two tabs refreshing together would sign the person out,
 * so every tab asks for a token while holding the same lock. Leaving takes the lock too:
 * a refresh that is already on its way finishes first and can't bring the cookies back afterwards.
 */
const alone = <T>(work: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request("old-max-token", work) as Promise<T> : work());

const token = (): Promise<string> => alone(async () => {
  if (held && held.until - Date.now() > 60_000) return held.token;
  const r = await fetch("/api/token", { method: "POST" }).catch(() => null);
  if (!r) throw new HevyDown("offline");
  if (r.status === 401) throw new SignedOut("no session");
  if (!r.ok) throw new HevyDown(`token ${r.status}`);
  held = (await r.json()) as { token: string; until: number };
  return held.token;
});

export const net: Net = { fetch: (...a) => fetch(...a), token, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now() };

/** Throws when the cookies could not be cleared, so the page never says "disconnected" while it isn't. */
export const disconnect = (): Promise<void> => alone(async () => {
  held = null;
  const r = await fetch("/api/disconnect", { method: "POST" }).catch(() => null);
  if (!r?.ok) throw new HevyDown("still signed in");
  note(null);
  tabs?.postMessage("left");
});
