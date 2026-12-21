import type { APIRequestContext } from "@playwright/test";

let staging: Promise<boolean> | undefined;

/** Whether the served build is staging (NEXT_PUBLIC_SITE_ENV=staging): its pages carry the Staging badge. */
export function isStagingBuild(request: APIRequestContext): Promise<boolean> {
  staging ??= request.get("/").then(async (res) => (await res.text()).includes('class="staging-badge"'));
  return staging;
}
