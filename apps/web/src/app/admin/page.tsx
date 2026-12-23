import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { IS_STAGING, SITE_NAME } from "@/lib/config";
import "./admin.css";

// Staging only (a 404 on purrhaps.io), dev accounts only: admin_dashboard() and
// the admin-insights Edge Function refuse everyone else. Kept out of search.
export const metadata: Metadata = IS_STAGING
  ? { title: `Admin dashboard · ${SITE_NAME}`, robots: { index: false, follow: false } }
  : { robots: { index: false, follow: false } };

export default function AdminPage() {
  if (!IS_STAGING) notFound();
  return <AdminDashboard />;
}
