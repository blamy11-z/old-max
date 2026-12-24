import { ACCESS, drop, ours, REFRESH, reply, type Env } from "../_lib/session.ts";

/** Forgets the sign-in. The page deletes the workouts it kept, because only the page has them. */
export const onRequestPost: PagesFunction<Env> = async ({ request }) => {
  if (!ours(request)) return reply({ error: "not_ours" }, 403);
  return reply({ ok: true }, 200, [drop(ACCESS), drop(REFRESH)]);
};
