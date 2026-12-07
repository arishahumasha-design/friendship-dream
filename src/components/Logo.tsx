/**
 * FD monogram, no accent color. Light mode: navy circle with white F and D.
 * Dark mode: very light circle with navy letters (colors come from the --logo-* tokens in globals.css).
 */
export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 140 140"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Friendship Dream logo"
    >
      <circle cx="70" cy="70" r="68" style={{ fill: "var(--logo-bg, #0B2545)" }} />
      <g
        transform="translate(0 10)"
        fill="none"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: "var(--logo-fg, #FFFFFF)" }}
      >
        <path d="M34 90V32H56" />
        <path d="M34 60H52" />
        <path d="M72 32H78A28 28 0 0 1 78 88H72Z" />
      </g>
    </svg>
  );
}
