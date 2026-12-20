/**
 * Tells screen readers what a Share tap did. The button's own text changes on
 * screen ("Copied!"), which assistive tech doesn't reliably announce. Always
 * rendered, so the live region exists before its text changes; visually hidden,
 * so it takes no space.
 */
export function ShareStatus({ label }: { label: string }) {
  const said = label === "Copied!" ? "Score copied" : label === "Not shared" ? "Not shared" : "";
  return (
    <span className="visually-hidden" role="status">
      {said}
    </span>
  );
}
