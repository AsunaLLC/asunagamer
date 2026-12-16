import type { Metadata } from "next";
import { AuthCallback } from "@/components/AuthCallback";
import { SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: `Signing in · ${SITE_NAME}`, robots: { index: false } };

export default function AuthCallbackPage() {
  return <AuthCallback />;
}
