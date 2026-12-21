import { FeedbackStore } from "@purrhaps/core";
import { browserStore } from "@/lib/storage";

let instance: FeedbackStore | null = null;

/** Browser only: call from effects and event handlers, never during render. */
export function getFeedbackStore(): FeedbackStore {
  instance ??= new FeedbackStore(browserStore());
  return instance;
}
