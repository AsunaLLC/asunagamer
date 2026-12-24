/**
 * Staging only: _routes.json (scripts/assemble-cdn.ts) sends requests here in
 * staging builds and no others, so on purrhaps.io this address is a 404.
 *
 * Cloudflare Access adds the visitor's verified login token to every request
 * it lets through (Cf-Access-Jwt-Assertion). This hands it back to the page,
 * same-origin only (no CORS headers), so lib/access-sso.ts can trade it with
 * the access-session Edge Function for a Purrhaps sign-in. The Edge Function
 * verifies the token; nothing here trusts it.
 */
export const onRequest = ({ request }: { request: Request }): Response => {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  return new Response(JSON.stringify(token ? { token } : { error: "No Access login." }), {
    status: token ? 200 : 401,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};
