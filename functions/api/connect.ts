import { configured, cookie, go, hevy, STATE, type Env } from "../_lib/session.ts";

/** Sends the visitor to Hevy's own sign-in. We never see the password. */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!configured(env)) return go("/app?hevy=closed");
  const state = crypto.randomUUID();
  const to = new URL("/oauth/authorize", hevy(env));
  to.searchParams.set("client_id", env.HEVY_CLIENT_ID);
  to.searchParams.set("redirect_uri", new URL("/api/callback", request.url).href);
  to.searchParams.set("state", state);
  return go(to.href, [cookie(STATE, state, 600)]);
};
