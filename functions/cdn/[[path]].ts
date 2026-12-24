/**
 * Cloudflare Pages Function: the only server code on the site. It serves days
 * and random-game levels, and keeps Premium ones locked (apps/web/edge/lock.ts).
 * Which requests reach it is set by _routes.json (scripts/assemble-cdn.ts).
 * `wrangler pages deploy` bundles it with the payloads `pnpm assemble` wrote.
 */
import locked from "../../apps/web/edge/generated/locked.json";
import { handleLocked } from "../../apps/web/edge/lock";

interface Context {
  request: Request;
  env: { ASSETS: { fetch(request: Request): Promise<Response> } };
}

export const onRequest = ({ request, env }: Context): Promise<Response> =>
  handleLocked(request, { ...locked, asset: (r) => env.ASSETS.fetch(r) });
