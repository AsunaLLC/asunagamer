import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY, STATIC_SECURITY_HEADERS, TRANSPORT_SECURITY_HEADERS } from "./security-headers";

const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");

describe("static and Function security headers", () => {
  it("keeps static headers and the shared transport policy in step", () => {
    for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
      expect(headers).toContain(`  ${name}: ${value}`);
    }
    expect(TRANSPORT_SECURITY_HEADERS["Strict-Transport-Security"]).toBe("max-age=31536000");
    expect(TRANSPORT_SECURITY_HEADERS["Strict-Transport-Security"]).not.toMatch(/preload|includeSubDomains/);
    expect(STATIC_SECURITY_HEADERS["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers).not.toContain("Content-Security-Policy-Report-Only");
  });

  it("allows the host, sandboxed games, Supabase, analytics and Turnstile", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self' 'unsafe-inline'");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-src 'self' https://challenges.cloudflare.com");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-ancestors 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain("https://*.supabase.co wss://*.supabase.co");
    expect(CONTENT_SECURITY_POLICY).toContain("https://static.cloudflareinsights.com");
    expect(CONTENT_SECURITY_POLICY).toContain("https://cloudflareinsights.com");
    expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
    expect(headers).toMatch(/\/cdn\/games\/\*\n\s+Access-Control-Allow-Origin: \*/);
  });
});
