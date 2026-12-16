import { FeedbackStore } from "@purrhaps/core";
import { browserStore } from "@/lib/storage";

/** Repository (owner/name) that playtest feedback issues are filed on. */
export const FEEDBACK_REPO = process.env.NEXT_PUBLIC_FEEDBACK_REPO || "AsunaLLC/asunagamer";

/** Commit the site was built from; next.config.ts fills it from GITHUB_SHA in CI. */
export const SITE_COMMIT = process.env.NEXT_PUBLIC_SITE_COMMIT ?? "";

let instance: FeedbackStore | null = null;

/** Browser only: call from effects and event handlers, never during render. */
export function getFeedbackStore(): FeedbackStore {
  instance ??= new FeedbackStore(browserStore());
  return instance;
}
