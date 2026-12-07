import type { CSSProperties } from "react";

/**
 * A whole number that counts up from 0 when it first appears (pure CSS, see .fd-count in globals.css).
 * Only for small counts (members, shares, items): money keeps its normal ৳ 1,23,456 format,
 * because a CSS counter cannot group digits. Screen readers get the plain number.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const n = Math.round(value);
  return (
    <span className={className}>
      <span aria-hidden className="fd-count tabular-nums" style={{ "--fd-to": n } as CSSProperties} />
      <span className="sr-only">{n}</span>
    </span>
  );
}
