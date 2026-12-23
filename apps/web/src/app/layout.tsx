import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AudioRoot } from "@/components/AudioRoot";
import { EventsRoot } from "@/components/EventsRoot";
import { KeyboardAvoider } from "@/components/KeyboardAvoider";
import { bootScript } from "@/lib/boot";
import { CF_BEACON_TOKEN, IS_STAGING, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import "@purrhaps/theme/font.css";
import "@purrhaps/theme/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: SITE_NAME,
  description: SITE_TAGLINE,
  // Staging (staging.purrhaps.io) stays out of search results; purrhaps.io is the real site.
  ...(IS_STAGING ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Draw under the notch and home bar; globals.css keeps content in the safe area.
  viewportFit: "cover",
  themeColor: "#fff3dc",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={IS_STAGING ? "staging" : undefined}>
      <head>
        {/* Starts today's manifest and game downloads before the app's JavaScript arrives (lib/boot.ts). */}
        <script dangerouslySetInnerHTML={{ __html: bootScript() }} />
      </head>
      <body>
        {IS_STAGING ? (
          <div className="staging-badge" aria-hidden="true">
            Staging
          </div>
        ) : null}
        {children}
        <AudioRoot />
        <EventsRoot />
        <KeyboardAvoider />
        {/* Cloudflare Web Analytics, host pages only (CF_BEACON_TOKEN in lib/config.ts). */}
        {CF_BEACON_TOKEN ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN })}
          />
        ) : null}
      </body>
    </html>
  );
}
