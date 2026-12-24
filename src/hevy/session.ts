import { HevyDown, type Net, SignedOut } from "./api.ts";

let held: { token: string; until: number } | null = null;

/**
 * Hevy refresh tokens work once. Two tabs refreshing together would sign the person out,
 * so every tab asks for a token while holding the same lock.
 */
async function token(): Promise<string> {
  if (held && held.until - Date.now() > 60_000) return held.token;
  const ask = async () => {
    const r = await fetch("/api/token", { method: "POST" }).catch(() => null);
    if (!r) throw new HevyDown("offline");
    if (r.status === 401) throw new SignedOut("no session");
    if (!r.ok) throw new HevyDown(`token ${r.status}`);
    held = (await r.json()) as { token: string; until: number };
    return held.token;
  };
  return navigator.locks ? navigator.locks.request("old-max-token", ask) : ask();
}

export const net: Net = { fetch: (...a) => fetch(...a), token, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now() };

export async function disconnect(): Promise<void> {
  held = null;
  await fetch("/api/disconnect", { method: "POST" }).catch(() => null);
}
