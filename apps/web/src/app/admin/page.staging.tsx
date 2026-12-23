import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { SITE_NAME } from "@/lib/config";
import "./admin.css";

// Staging builds only: next.config.ts adds the `staging.tsx` page extension
// when NEXT_PUBLIC_SITE_ENV=staging, so production builds have no /admin/ page
// and no dashboard code in the module graph (it would reshuffle the player
// pages' shared chunks). Dev accounts only: admin_dashboard() and the
// admin-insights Edge Function refuse everyone else. Kept out of search.
export const metadata: Metadata = { title: `Admin dashboard · ${SITE_NAME}`, robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminDashboard />;
}
