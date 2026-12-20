/** A padlock in the site's chunky outlined style, for anything that needs Premium. Takes the text colour. */
export function LockIcon({ size = 22, className = "lock-icon" }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="4" y="10.5" width="16" height="11" rx="3" fill="var(--pp-paper)" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="12" cy="16" r="1.75" fill="currentColor" />
    </svg>
  );
}
