import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** WCAG 2.2 A and AA: the bar every page, dialog and game is held to. */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export interface AxeOptions {
  /** CSS selectors to check; the whole page when omitted. An iframe selector checks that frame's document. */
  include?: string[];
  /** CSS selectors to skip. */
  exclude?: string[];
  /** Rule ids to switch off, each with the reason, e.g. `{ "color-contrast": "animated demo mid-fade" }`. */
  disable?: Record<string, string>;
}

/**
 * Run axe-core against the page (and the frames inside it) and return one
 * line per violation and node, so a failing expect shows exactly what broke:
 * `rule (impact): target: summary`. An empty list means it passed.
 */
export async function axeViolations(page: Page, options: AxeOptions = {}): Promise<string[]> {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  for (const sel of options.include ?? []) builder = builder.include(sel);
  for (const sel of options.exclude ?? []) builder = builder.exclude(sel);
  const off = Object.keys(options.disable ?? {});
  if (off.length) builder = builder.disableRules(off);
  const { violations } = await builder.analyze();
  return violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} (${v.impact ?? "?"}): ${n.target.join(" >>> ")}: ${n.failureSummary?.split("\n").slice(1).join(" ").trim() ?? v.help}`),
  );
}
