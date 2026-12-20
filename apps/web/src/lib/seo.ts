import type { Metadata } from "next";
import { IS_STAGING, SITE_NAME } from "./config";

export const routes = ["/", "/games/", "/play/", "/spin/", "/privacy/", "/terms/"] as const;

export function absolute(path: string) {
  return new URL(path, process.env.SITE_ORIGIN).href;
}

export function pageMetadata(path: (typeof routes)[number], title: string, description: string): Metadata {
  if (IS_STAGING) return { title, description };
  const url = absolute(path);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, url, title, description },
    twitter: { card: "summary", title, description },
  };
}
