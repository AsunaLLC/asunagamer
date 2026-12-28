import { DAY_TARGET, PUZZLE_POINTS, PUZZLES_PER_DAY } from "@purrhaps/core";
import { CHARACTER } from "@purrhaps/theme";
import { ACCOUNTS_ENABLED, PREMIUM_ENABLED, PREMIUM_PRICE_LABEL, SITE_NAME } from "./config";

/**
 * Search and AI crawlers that robots.txt names on purrhaps.io, so they can
 * find the site when someone asks for daily puzzle games. A crawler with its
 * own group skips the `*` group, so each gets the same rules.
 */
export const AI_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "CCBot",
] as const;

/** Search engines read staging's noindex tags; the rest are shut out of staging entirely. */
export const STAGING_ALLOWED_CRAWLERS: readonly string[] = ["Bingbot"];

/** Never crawled: game bundles and daily manifests, which hold the answers. */
export const PRIVATE_PATHS = ["/cdn/"];

/** One factual sentence pair for search snippets and AI answers. Never names a day's puzzles. */
export function aboutText(gameCount: number): string {
  return (
    `${SITE_NAME} is a free daily puzzle game you play in your web browser. ` +
    `Every day at midnight Pacific time, ${CHARACTER.name} the cat sets three free puzzles, the same for everyone in the world, ` +
    `drawn from ${gameCount} word, logic, memory and number games. ` +
    `If you enjoy a daily puzzle like Wordle, ${SITE_NAME} gives you three different ones every day.`
  );
}

export interface Faq {
  question: string;
  answer: string;
}

/** The landing page's questions. The FAQPage JSON-LD repeats them word for word. */
export function faqs(): Faq[] {
  const free = PREMIUM_ENABLED
    ? `Yes. Today's three puzzles and one random game a day are free for everyone, with nothing to download. Past days and unlimited random games are part of ${SITE_NAME} Premium, ${PREMIUM_PRICE_LABEL}.`
    : `Yes. Every puzzle is free to play in your browser, with nothing to download.`;
  const account = ACCOUNTS_ENABLED
    ? `No. You can play as a guest and your results stay on your device. A free account is optional: it keeps your streak and results in step across devices${PREMIUM_ENABLED ? ", and Premium needs one" : ""}.`
    : `No. Just open the site and play. Your results and streak stay on your device.`;
  return [
    {
      question: `How does ${SITE_NAME} work?`,
      answer:
        `At midnight Pacific time, three new puzzles appear for everyone. Play them in order: the next one opens when you finish the one before. ` +
        `Finish all three to keep your daily streak, then share your results without giving away the answers.`,
    },
    { question: `Is ${SITE_NAME} free?`, answer: free },
    {
      question: "How long does it take?",
      answer: `A few minutes a puzzle. Each game has a short animated how-to-play before you start.`,
    },
    {
      question: "How does scoring work?",
      answer:
        `Each puzzle scores up to ${PUZZLE_POINTS} points and earns a tier: Purrfect (100), Great (80 to 99), Good (60 to 79), Cleared (under 60) or Knocked off. ` +
        `The day's three scores fill the Purr Meter, out of ${PUZZLE_POINTS * PUZZLES_PER_DAY}. Reach ${DAY_TARGET} to beat ${CHARACTER.name}.`,
    },
    { question: "Do I need an account?", answer: account },
    {
      question: "What can I play it on?",
      answer: "Any phone, tablet or computer with a modern web browser. There is nothing to install.",
    },
  ];
}
