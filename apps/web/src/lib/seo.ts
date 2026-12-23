import type { Metadata } from "next";
import { IS_STAGING, SITE_NAME } from "./config";

export const routes = ["/", "/how-to-play/", "/games/", "/play/", "/spin/", "/privacy/", "/terms/"] as const;

export function absolute(path: string) {
  return new URL(path, process.env.SITE_ORIGIN).href;
}

export function pageMetadata(path: (typeof routes)[number], title: string, description: string): Metadata {
  if (IS_STAGING) return { title, description };
  const url = absolute(path);
  const images = [{
    url: absolute("/share.png"),
    width: 1200,
    height: 630,
    alt: "Purrhaps: Mewtex the calico cat in round glasses beside the Purrhaps wordmark",
  }];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
