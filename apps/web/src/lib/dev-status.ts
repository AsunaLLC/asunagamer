/**
 * The dev tier as the `is_dev()` database function reports it. DOM-free so
 * it can be unit tested and reused by the future app.
 *
 * `unknown` until the check finishes; callers must treat it as not dev.
 */
export type DevState = { status: "unknown" } | { status: "ready"; dev: boolean };

/** Only a literal `true` is a dev: anything else, malformed or missing, is not. */
export function parseIsDev(value: unknown): boolean {
  return value === true;
}
