import { configured, cookies, drop, go, keep, Lost, Refused, STATE, trade, type Env } from "../_lib/session.ts";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!configured(env)) return go("/app?hevy=closed");
  const q = new URL(request.url).searchParams, done = [drop(STATE)];
  if (q.get("error")) return go("/app?hevy=denied", done);
  const state = q.get("state"), code = q.get("code");
  if (!code || !state || state !== cookies(request)[STATE]) return go("/app?hevy=expired", done);
  try {
    const t = await trade(env, { grant_type: "authorization_code", code });
    return go("/app?hevy=connected", [...done, ...(await keep(t, env.SESSION_KEY))]);
  } catch (e) {
    return go(`/app?hevy=${e instanceof Lost ? "expired" : e instanceof Refused ? "refused" : "down"}`, done);
  }
};
