/** Bundled drawing sheets, by id. DOM-free so the rules and tests can use it. */
export const DRAWING_IDS = ["barcode", "mouse", "mousetrap", "spring", "straw"] as const;
export type DrawingId = (typeof DRAWING_IDS)[number];

export function isDrawingId(id: unknown): id is DrawingId {
  return typeof id === "string" && (DRAWING_IDS as readonly string[]).includes(id);
}
