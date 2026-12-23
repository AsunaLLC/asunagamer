// Staging only (copied into apps/web/out by .github/workflows/staging.yml):
// the one bit of server code on staging.purrhaps.io. _routes.json sends only
// /api/access-token here; every other path is served as static files.
//
// Cloudflare Access adds the visitor's verified login token to every request
// it lets through (Cf-Access-Jwt-Assertion). This hands it back to the page,
// same-origin only (no CORS headers), so lib/access-sso.ts can trade it with
// the access-session Edge Function for a Purrhaps sign-in. The Edge Function
// verifies the token; nothing here trusts it.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/access-token") {
      const token = request.headers.get("Cf-Access-Jwt-Assertion");
      return new Response(JSON.stringify(token ? { token } : { error: "No Access login." }), {
        status: token ? 200 : 401,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
