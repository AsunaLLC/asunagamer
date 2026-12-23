/** Shared with Pages Functions; no browser or framework dependencies. */
export const TRANSPORT_SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
} as const;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cloudflareinsights.com https://*.cloudflareinsights.com https://challenges.cloudflare.com",
  "frame-src 'self' https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.supabase.co https://checkout.stripe.com https://billing.stripe.com",
  "frame-ancestors 'self'",
].join("; ");

export const STATIC_SECURITY_HEADERS = {
  ...TRANSPORT_SECURITY_HEADERS,
  "X-Frame-Options": "SAMEORIGIN",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
} as const;
