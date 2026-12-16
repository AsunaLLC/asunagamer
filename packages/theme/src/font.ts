/** The brand font family and weight range, as declared in font.css. */
export const FONT_FAMILY = "Purrhaps Nunito";
export const FONT_WEIGHT = "200 1000";

/**
 * Host only: where the bundler put the font file that font.css loads. Call it
 * in the browser (an effect), not while rendering.
 */
export function fontFileUrl(): string {
  return new URL("./fonts/nunito-latin-wght-normal.woff2", import.meta.url).href;
}
