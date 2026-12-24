import { ACCESS, configured, cookies, drop, keep, Lost, open, ours, REFRESH, reply, trade, type Env } from "../_lib/session.ts";

const MARGIN = 5 * 60_000;

/**
 * Hands the page an access token that lives an hour at most. The refresh token stays in a cookie scripts can't read.
 * A refresh token works once, so the page asks under a lock and we only spend it when the hour is nearly over.
 */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!ours(request)) return reply({ error: "not_ours" }, 403);
  if (!configured(env)) return reply({ error: "closed" }, 503);
  const jar = cookies(request);
  const now = await open(jar[ACCESS], ACCESS, env.SESSION_KEY);
  if (now) {
    const [token, until] = JSON.parse(now) as [string, number];
    if (until - Date.now() > MARGIN) return reply({ token, until });
  }
  const refresh = await open(jar[REFRESH], REFRESH, env.SESSION_KEY);
  if (!refresh) return reply({ error: "signed_out" }, 401, jar[REFRESH] ? [drop(ACCESS), drop(REFRESH)] : []);
  try {
    const t = await trade(env, { grant_type: "refresh_token", refresh_token: refresh });
    return reply({ token: t.access, until: t.until }, 200, await keep(t, env.SESSION_KEY));
  } catch (e) {
    if (e instanceof Lost) return reply({ error: "signed_out" }, 401, [drop(ACCESS), drop(REFRESH)]);
    return reply({ error: "hevy_down" }, 502);
  }
};
