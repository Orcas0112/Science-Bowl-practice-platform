export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="2" y="2" width="28" height="28" />
      <ellipse cx="16" cy="16" rx="11" ry="4.5" />
      <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(60 16 16)" />
      <ellipse cx="16" cy="16" rx="11" ry="4.5" transform="rotate(120 16 16)" />
      <circle cx="16" cy="16" r="2" fill="hsl(var(--signal))" stroke="none" />
    </svg>
  );
}
